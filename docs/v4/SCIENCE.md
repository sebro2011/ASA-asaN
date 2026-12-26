# Scientific methods and interpretation

## Evidence labels

**Observational** applies to returned catalog records, processed survey imagery and the time-stamped weather feed. MAST resolves names. NASA Image Library keyword hits can include illustrations. The local finder list is a rounded reference catalog. A drawing, an uploaded number or a simulation cannot establish an astronomical observation.

**Simulated** covers numerical solutions and analytic models with specified assumptions. **Hypothetical** covers altered gravity, simplified capture, user-designed worlds and settlement rules. Numerical checks cover selected benchmark cases. No trajectory has been calibrated to an ephemeris or certified for mission operations.

## Universe X

All states are Cartesian SI. The editor converts AU, km and km/s to SI. The solar preset uses the existing catalog of gravitational parameters and synthetic coplanar phases, with initial barycentric motion removed. It has no observation date. A custom state is used as entered. The effective constant is G′ = k × 6.67430 × 10⁻¹¹ m³ kg⁻¹ s⁻². With point masses, acceleration is Σ G′mⱼ(rⱼ−rᵢ)/|rⱼ−rᵢ|³. The potential is −Σᵢ<ⱼ G′mᵢmⱼ/rᵢⱼ. Kinetic energy is Σ mᵢvᵢ²/2.

Each velocity Verlet step applies a half kick, full drift, and half kick from the recomputed forces. The solver rounds the number of steps and adjusts the actual step to end at the requested duration. Runs allow 2–12 bodies, 1–200,000 steps and at most 501 samples. Error is the largest sampled |E−E₀|/|E₀|. The 10⁻⁴ threshold is a warning heuristic. Small energy error does not bound orbital phase error. Very small total energy can amplify relative error. The summary of minimum separations uses integration positions. The displayed speed is in the simulation frame.

First contact solves |Δr + τΔv_half|² = (R₁+R₂)² on each linear drift. The earliest nonnegative root inside that step ends the run. This approximation can bias impact time and velocity near very strong accelerations. Initially contacting systems are rejected. The capture proxy uses R = 2G′M/c². There is no relativistic correction to its acceleration, fragmentation, fluid response, radiation, tidal disruption, merger or post-impact prediction.

**Reproduce a check.** Import the [inner planets input](example.json) with Replay a passport. Pin the run, repeat at half step, compare peak energy errors and inspect both final positions in CSV. For a two-body test, choose the relative speed √[G′(M+m)/a] and duration 2π√[a³/(G′(M+m))]. The test suite checks second-order convergence for a circular orbit. Scientific constants and reference elements can be checked at [JPL](https://ssd.jpl.nasa.gov/astro_par.html), [JPL approximate elements](https://ssd.jpl.nasa.gov/planets/approx_pos.html) and [NIST](https://physics.nist.gov/cgi-bin/cuu/Value?bg).

### Independent contact-time check

For two nonrotating spheres released from rest at separation r₀ in this Newtonian model, let x = (R₁ + R₂)/r₀ and μ = G′(M₁ + M₂). Integrating radial energy conservation gives t = √[r₀³/(2μ)] (acos √x + √[x(1−x)]). The [numerical test](../../scripts/test-v4.mjs) compares the measured time of first contact with this analytic value at three steps. The final drift can be a fraction of a step. Elapsed time comes from the final sample. See [test results](TESTS.md) for the measured differences.

## Relativity

Use rɡ = GM/c², c = 299792458 m/s and nominal solar GM = 1.3271244 × 10²⁰ m³/s². Distances in the equations below are in rɡ. The spin a = cJ/(GM²) lies in [0, 0.998]. The outer Kerr horizon is 1 + √(1−a²). The prograde equatorial marginally stable orbit uses the closed form of [Bardeen, Press and Teukolsky (1972)](https://doi.org/10.1086/151796). At zero spin the horizon is 2 and ISCO is 6. These are Boyer–Lindquist coordinate radii.

For a supported locally nonrotating equatorial observer the lapse is α = √[(r²−2r+a²)/(r²+a²+2a²/r)]. One local hour corresponds to 1/α hours at infinity. The control stays outside r = 2. This is neither a plunging nor a geodesically orbiting clock.

The trajectory integrates an equatorial Kerr null ray with E = 1, Carter constant Q = 0 and signed impact parameter b. In Mino time, with u = 1/r,

- (du/dλ)² = 1 + (a²−b²)u² + 2(b−a)²u³
- u″ = (a²−b²)u + 3(b−a)²u²
- φ′ = [b + 2(a−b)u]/[1 − 2u + a²u²].

The ray starts inward at r = 50. The solver limits angular step, stops 0.005 rɡ outside the coordinate singularity or beyond r = 51, and reports an unresolved path after 16,000 iterations. The 2D chart maps r and φ to polar display coordinates. Capture near the separatrix is step sensitive. A Schwarzschild test brackets the critical |b| = 3√3.

The separate disk image uses a precomputed Schwarzschild bending table with u″ + u = 3u² in ray-plane angle and interpolated intersections with an inclined thin disk. Kerr spin sets the inner edge only. Color, asymmetry and brightness are illustrative. The bright rim indicates the approximate shadow edge. This renderer omits full Kerr ray tracing, gas dynamics, transfer, redshift and a calibrated spectral response.

## Sky and time

The finder is a gnomonic projection centered on the target, north up and east left. Three selected line figures are mnemonic asterisms. They do not define IAU boundaries. Coordinates are in degrees with east longitude positive. In the planner D is days from J2000 noon. Local hour angle in degrees is H = 280.46061837 + 360.98564736629 D + longitude − RA. At latitude φ and declination δ, sin altitude = sin φ sin δ + cos φ cos δ cos H. The maximum of 97 quarter-hour samples estimates culmination over 24 hours. No precession, refraction, proper motion, terrain, daylight or weather correction is applied. UTC approximates UT1. A target above the horizon may be invisible.

- [CDS SIMBAD](https://simbad.cds.unistra.fr/) provides a reference for the rounded named positions. Online name resolution uses [MAST](https://mast.stsci.edu/api/). [ESA Gaia Archive](https://gea.esac.esa.int/archive/) gives DR3 designations, ICRS positions and G-band mean magnitudes. DR3 positions have reference epoch J2016.0. Nearby bright stars can move appreciably. Catalog magnitudes can be missing.
- [Aladin Lite](https://aladin.cds.unistra.fr/AladinLite/) and [HiPS2Fits](https://alasky.cds.unistra.fr/hips-image-services/hips2fits) expose DSS2 optical, 2MASS near-IR and AllWISE mid-IR color views. Survey epochs, angular resolution and scaling differ. JPEG brightness is unsuitable for photometry. Acknowledge CDS, ESA/Gaia/DPAC and the original survey teams for data used in research. Check each provider's attribution requirements.
- Cosmic Time Machine assumes flat pressureless matter plus Λ with ΩΛ = 1−Ωₘ. Age is 2 asinh[√(ΩΛ/Ωₘ)/(1+z)³ᐟ²] / (3 H₀ √ΩΛ). The illustrative default H₀ = 67.4 km/s/Mpc and Ωₘ = 0.315 follow [Planck 2018](https://doi.org/10.1051/0004-6361/201833910). Radiation is neglected. Use only for the displayed range.

### Lunar eclipses

[The eclipse lab](../../src/features/beyond/eclipse.ts) uses [Astronomy Engine](https://github.com/cosinekitty/astronomy/tree/master/source/js) to find lunar eclipses from two years before the current UTC year through eight years after it. Each stage begins and ends one reported half-duration either side of maximum. Times round to the nearest minute in Sri Lanka Standard Time (UTC+05:30). A +1 after a time indicates the day after the eclipse begins.

The simulation projects the Moon onto a plane perpendicular to the Sun–Earth axis. It measures the intersection of the Moon’s disc with the umbra as a fraction of the lunar disc area. The model uses a lunar radius of 1,737.4 km, a solar radius of 695,700 km and an effective Earth radius of 6,459 km including 88 km of atmosphere. During a penumbral eclipse the percentage stays at zero even though the Moon dims. Colour, brightness and orientation are illustrative. [NASA explains the light and shadow](https://science.nasa.gov/moon/eclipses/).

The lab opens on a current local event when possible, then favours the next total eclipse with the Moon above the horizon at maximum. The city changes the observing window and direction. The window uses the apparent altitude of the Moon’s centre above a flat horizon at sea level, including standard atmospheric refraction. The Moon can cross that horizon at most once during an eclipse at the four supported Sri Lankan latitudes. An event can appear in the local list even if only the faint penumbral stage is above the horizon. Clouds, local obstructions, twilight and the observer’s elevation can affect what is visible.

## Additional models

| Model | Computation and scope |
| --- | --- |
| Galaxy | Plummer sphere v² = GMr²/(r²+b²)³ᐟ². The enclosed spherical mass omits disk geometry and separate halo fitting. |
| Exoplanet | Surface g in Earth ratios. Incident F = 1361 L/d² W/m² in solar luminosities and AU. Equilibrium T = [F(1−A)/(4σ)]¹ᐟ⁴ assumes uniform reradiation and unit emissivity. |
| Impactor | Homogeneous sphere m = πρD³/6 and E = mv²/2. One megaton TNT equals 4.184 × 10¹⁵ J. Atmospheric losses and damage are outside the model. |
| Waves | Chirp mass ℳ = (m₁m₂)³ᐟ⁵/(m₁+m₂)¹ᐟ⁵. With τ = Gℳ/c³, optimal strain is 4τ⁵ᐟ³(πf)²ᐟ³c/D and leading coalescence time is 5τ⁻⁵ᐟ³(πf)⁻⁸ᐟ³/256. The approximate test-particle ISCO cutoff is c³/(6³ᐟ²πGM). No spins, eccentricity, redshift, detector response or merger waveform. |
| Audio | Orbital frequencies scale as a⁻³ᐟ², mapping Earth to approximately 220 Hz. The binary sweep is an exponential 2-second illustration. |
| Docking | Relative velocity changes by 0.1 m/s per pulse, followed by 2 s of drift. A soft dock requires contact at ≤0.2 m/s within 60 s. No attitude or orbital coupling. |
| NOVA | Forge sample standard deviation uses n−1. Predictions scale circular period as G⁻¹ᐟ² at fixed radius with retuned speed, impact energy as D³ at fixed speed and density, and horizon radius as mass at fixed dimensionless spin. No model output supplies measured values. Crossref metadata confirms record identity only. |

## Mars teaching assumptions

The four-person game uses a 5 × 5 grid and increments one sol per turn. All capacities, efficiencies, environmental cycles, penalties and scores are hypothetical. Energy is shared proportionally across loads. A panel gives 18 kWh per sol and 25% of that on every eighth and ninth sol of a nine-sol cycle. A habitat stores 12 kWh. At full power each extractor produces 18 kg water, electrolysis yields at most 5 kg oxygen per module using 1.125 kg water per kg oxygen, then farms use 0.75 kg water per food unit up to 4 units per module. Daily demand is 8 kg water, 3.36 kg oxygen and 4 food units.

Dose is 0.6 mSv per sol or 8 on every twelfth sol, halved per shield. Health loses 18 per exhausted resource with unmet demand, 12 times the unserved power fraction and 1.5 times dose. The displayed score rounds health + 10 per sol + 25 per current objective. Death ends progression. These rules cannot estimate real mission risk, life-support sizing or medical outcomes.
