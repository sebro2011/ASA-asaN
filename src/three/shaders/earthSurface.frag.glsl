// Photorealistic orbital Earth surface shader derived strictly from bundled
// NASA Blue Marble (day), Black Marble (night), global cloud, topographic
// normal, and ocean specular-mask textures.
// Composed with `common.glsl` (provides cosmoraSaturate, cosmoraFresnel, cosmoraTerminator).

uniform mat4 modelMatrix;
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform sampler2D uClouds;
uniform sampler2D uNormalMap;
uniform sampler2D uSpecularMap;
uniform vec3 uSunDirection;
uniform float uCloudOffsetU;
uniform float uCloudShadowStrength;
uniform float uReliefStrength;
uniform float uOceanSpecularStrength;
uniform float uHasNormalMap;
uniform float uHasSpecularMap;

varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vPositionWorld;

// Subtle filmic highlight rolloff so intense ocean sunglint stays smooth.
vec3 cosmoraFilmicSoft(vec3 x) {
  return x / (vec3(1.0) + x * 0.26);
}

// Estimate open-ocean surface probability directly from NASA Blue Marble RGB
// chrominance when the dedicated NASA specular water mask is still streaming.
float estimateOceanMask(vec3 albedo) {
  float luma = dot(albedo, vec3(0.299, 0.587, 0.114));
  float blueExcess = albedo.b - max(albedo.r * 1.18, albedo.g * 0.96);
  float waterTone = smoothstep(0.015, 0.14, blueExcess);
  float notPolarIce = 1.0 - smoothstep(0.46, 0.72, luma);
  return cosmoraSaturate(waterTone * notPolarIce);
}

void main() {
  vec3 geomNormal = normalize(vNormalWorld);
  vec3 viewDir = normalize(cameraPosition - vPositionWorld);
  vec3 sunDir = normalize(uSunDirection);

  vec3 dayTex = texture2D(uDay, vUv).rgb;
  vec3 nightTex = texture2D(uNight, vUv).rgb;

  // Use exact NASA ocean/river specular mask when loaded, falling back to chrominance.
  float oceanMask = estimateOceanMask(dayTex);
  if (uHasSpecularMap > 0.5) {
    float specSample = texture2D(uSpecularMap, vUv).r;
    oceanMask = cosmoraSaturate(mix(oceanMask, smoothstep(0.08, 0.55, specSample), 0.88));
  }
  float landMask = 1.0 - oceanMask;

  //Perturb continental surface normal using NASA 2K topographic normal map
  // via portable spherical tangent frame (no WebGL1-optional dFdx/dFdy needed).
  vec3 normal = geomNormal;
  if (uHasNormalMap > 0.5 && uReliefStrength > 0.001 && landMask > 0.02) {
    // The map rotates with the tilted planet, not the world Y axis.
    float longitude = vUv.x * 6.28318530718;
    vec3 tangent = normalize(mat3(modelMatrix) * vec3(sin(longitude), 0.0, cos(longitude)));
    vec3 bitangent = cross(geomNormal, tangent);
    vec3 mapN = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
    float bumpGain = uReliefStrength * 2.35 * landMask;
    normal = normalize(geomNormal + tangent * mapN.x * bumpGain + bitangent * mapN.y * bumpGain);
  }

  float sunDotGeom = dot(geomNormal, sunDir);
  float sunDot = dot(normal, sunDir);
  float dayMix = cosmoraTerminator(geomNormal, sunDir, -0.16, 0.30);

  // Subtle continental micro-relief fallback when normal map is absent/disabled.
  float reliefShade = 1.0;
  if (uHasNormalMap < 0.5 && uReliefStrength > 0.001) {
    vec2 texel = vec2(0.0009, 0.0018);
    float hC = dot(dayTex, vec3(0.299, 0.587, 0.114));
    float hU = dot(texture2D(uDay, vUv + vec2(texel.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
    float hV = dot(texture2D(uDay, vUv + vec2(0.0, texel.y)).rgb, vec3(0.299, 0.587, 0.114));
    float slope = clamp(((hU - hC) - (hV - hC)) * 4.5, -0.5, 0.5);
    reliefShade = 1.0 + slope * uReliefStrength * landMask * dayMix;
  }

  // Physically-plausible Lambertian + topographic day illumination.
  float diffuse = max(0.0, sunDot);
  vec3 dayLit = dayTex * (0.065 + 1.12 * diffuse) * reliefShade;

  // Cloud-cast shadow projected gently onto the sunlit surface.
  float cloudCover = 0.0;
  if (uCloudShadowStrength > 0.001 && dayMix > 0.01) {
    vec2 shadowUv = vec2(fract(vUv.x + uCloudOffsetU - 0.0028), clamp(vUv.y - 0.0016, 0.0, 1.0));
    cloudCover = texture2D(uClouds, shadowUv).a;
    dayLit *= 1.0 - cloudCover * uCloudShadowStrength * dayMix;
  }

  // Solar sunglint across open oceans, seas, and major rivers.
  vec3 halfVec = normalize(sunDir + viewDir);
  float specBase = max(dot(geomNormal, halfVec), 0.0);
  float specCore = pow(specBase, 68.0);
  float specBroad = pow(specBase, 14.0);
  float cloudAtten = 1.0 - cloudCover * 0.80;
  float grazing = 1.0 - cosmoraSaturate(dot(viewDir, halfVec));
  float fresnelWater = 0.54 + 3.5 * pow(grazing, 5.0);
  float glintWeight = fresnelWater * oceanMask * dayMix * cloudAtten * uOceanSpecularStrength;
  vec3 oceanGlint = (vec3(1.0, 0.96, 0.88) * specCore * 0.82 + vec3(0.52, 0.80, 1.0) * specBroad * 0.24) * glintWeight;

  // Warm Rayleigh sunset/sunrise scattering band hugging the solar terminator.
  float twilightBand = exp(-pow(abs((sunDotGeom - 0.03) * 6.2), 2.0));
  float limbBoost = 0.45 + 0.55 * cosmoraFresnel(geomNormal, viewDir, 1.8);
  vec3 twilightTint = vec3(0.96, 0.44, 0.18) * twilightBand * limbBoost * 0.085;

  // NASA 4K Black Marble night side: crisp sodium-amber urban corridors + faint airglow.
  vec3 cityLights = pow(max(nightTex, vec3(0.0)), vec3(1.22)) * vec3(1.48, 1.12, 0.70);
  float nightFade = 1.0 - smoothstep(-0.18, 0.14, sunDotGeom);
  vec3 darkAmbient = dayTex * vec3(0.020, 0.038, 0.072);
  vec3 nightColor = darkAmbient + cityLights * nightFade * 1.12;

  // Inner Rayleigh atmospheric veil strongest toward the sunlit horizon limb.
  float fresnel = cosmoraFresnel(geomNormal, viewDir, 2.85);
  vec3 dayAtmo = vec3(0.16, 0.43, 0.88) * fresnel * (0.035 + 0.68 * dayMix);
  vec3 nightAtmo = vec3(0.06, 0.15, 0.32) * fresnel * (1.0 - dayMix) * 0.12;

  vec3 surface = mix(nightColor, dayLit, dayMix) + oceanGlint + twilightTint + dayAtmo + nightAtmo;
  gl_FragColor = vec4(cosmoraFilmicSoft(surface), 1.0);
  #include <colorspace_fragment>
}
