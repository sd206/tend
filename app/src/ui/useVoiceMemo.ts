import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useCallback, useState } from 'react';

/** Tap to start, tap to stop. Yields a local file URI (m4a/AAC on iOS & Android). */
export function useVoiceMemo() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const [uri, setUri] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const start = useCallback(async () => {
    setMessage(null);
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setMessage('Microphone access is off. You can turn it on in Settings, or just type.');
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setUri(null);
  }, [recorder]);

  const stop = useCallback(async () => {
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false });
    setUri(recorder.uri);
  }, [recorder]);

  const toggle = useCallback(() => {
    (state.isRecording ? stop() : start()).catch((e) => {
      console.warn('[voice]', e);
      setMessage("Couldn't record just now. Typing works too.");
    });
  }, [state.isRecording, start, stop]);

  return {
    isRecording: state.isRecording,
    durationMs: state.durationMillis,
    uri,
    message,
    toggle,
    clear: () => setUri(null),
  };
}
