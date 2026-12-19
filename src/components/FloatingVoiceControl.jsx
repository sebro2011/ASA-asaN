'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Sparkles, AlertCircle } from 'lucide-react';
import { useVoiceNavigation } from '../hooks/useVoiceNavigation';

/** Voice navigation with live transcript and command feedback. */
export default function FloatingVoiceControl({
  onNavigate,
  onCameraAction,
  lang = 'en-US',
  className = ''
}) {
  const [showHelp, setShowHelp] = useState(false);

  const {
    isListening,
    transcript,
    lastCommand,
    error,
    supported,
    toggleListening
  } = useVoiceNavigation({ onNavigate, onCameraAction, lang });

  return (
    <div className={`cosmora-voice fixed flex flex-col items-end gap-2 font-sans select-none ${className}`}>

      {/* Real-time Voice Command Toast / Feedback Bubble */}
      <AnimatePresence>
        {(isListening || lastCommand || error) && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="max-w-xs p-3 rounded-[14px] apple-liquid-glass shadow-2xl text-xs space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1 font-mono text-[10px]">
              <span className="flex items-center gap-1.5 text-cyan-300 font-bold">
                {isListening ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                    <span>LISTENING...</span>
                  </>
                ) : (
                  <span>VOICE RECOGNITION</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setShowHelp(!showHelp)}
                className="text-ink-3 hover:text-ink transition cursor-pointer"
              >
                {showHelp ? 'Hide' : 'Commands?'}
              </button>
            </div>

            {/* Live Transcript */}
            {transcript && (
              <p className="text-ink-2 text-xs italic line-clamp-2">
                "{transcript}"
              </p>
            )}

            {/* Last Recognized Command */}
            {lastCommand && (
              <div className="flex items-center gap-1.5 text-signal font-mono text-[11px] font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Command: {lastCommand.label}</span>
              </div>
            )}

            {/* Error Notice */}
            {error && (
              <div className="flex items-center gap-1 text-critical text-[11px]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Commands Quick List */}
            {showHelp && (
              <div className="pt-1.5 border-t border-white/10 text-[10px] text-ink-3 font-mono space-y-0.5">
                <p>🗣️ Say: <b>"Mars"</b>, <b>"ISS"</b>, <b>"Sun"</b>, <b>"Exoplanets"</b></p>
                <p>🎥 Camera: <b>"Rotate"</b>, <b>"Reset view"</b>, <b>"Zoom in"</b></p>
                <p>සිංහල: <b>"අඟහරු"</b>, <b>"මධ්‍යස්ථානය"</b>, <b>"කැරකෙන්න"</b></p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        className="cosmora-voice__button lg-specular"
        onClick={toggleListening}
        disabled={!supported}
        aria-pressed={isListening}
        aria-label="Voice control"
        title={supported ? (isListening ? 'Stop Voice Control' : 'Start Voice Control') : 'Speech recognition not supported in this browser'}
      >
        {supported ? <Mic size={23} aria-hidden="true" /> : <MicOff size={23} aria-hidden="true" />}
      </button>
    </div>
  );
}
