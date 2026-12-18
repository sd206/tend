import type { ResearchTiming } from '@shared/model';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { canSave } from '@/logic/idea';
import { findTopicByName, sortTopics } from '@/logic/grouping';
import { defaultTimingFor, TIMING_OPTIONS } from '@/logic/timing';
import { createTopic, saveIdea } from '@/services/ideas';
import { useSession, useUid } from '@/services/session';
import { Button, Chip, Field, Label, Muted, Row, styles } from './components';
import { colors, radius, space } from './theme';
import { useVoiceMemo } from './useVoiceMemo';

export interface CaptureFormProps {
  initialText?: string;
  initialUrl?: string;
  source?: 'text' | 'share';
  onSaved?: () => void;
}

const fmtDuration = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function CaptureForm({ initialText = '', initialUrl = '', source = 'text', onSaved }: CaptureFormProps) {
  const uid = useUid();
  const { topics } = useSession();
  const [text, setText] = useState(initialText);
  const [url, setUrl] = useState(initialUrl);
  const [showLink, setShowLink] = useState(Boolean(initialUrl));
  const [topicId, setTopicId] = useState<string | null>(null);
  const [timing, setTiming] = useState<ResearchTiming>(defaultTimingFor(null));
  const [newTopicOpen, setNewTopicOpen] = useState(false);
  const [newTopic, setNewTopic] = useState('');
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const voice = useVoiceMemo();
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setText(initialText);
    setUrl(initialUrl);
    if (initialUrl) setShowLink(true);
  }, [initialText, initialUrl]);
  useEffect(
    () => () => {
      if (noteTimer.current) clearTimeout(noteTimer.current);
    },
    [],
  );

  const sorted = useMemo(() => sortTopics(topics), [topics]);

  const pickTopic = (id: string | null) => {
    setTopicId(id);
    setTiming(defaultTimingFor(id ? topics.find((t) => t.id === id) : null));
  };

  const addTopic = () => {
    const name = newTopic.trim();
    if (!name) return;
    const existing = findTopicByName(topics, name);
    const t = existing ?? createTopic(uid, name);
    pickTopic(t.id);
    setNewTopic('');
    setNewTopicOpen(false);
  };

  const ready = canSave(text, url, Boolean(voice.uri)) && !voice.isRecording;

  const save = () => {
    if (!ready) return;
    saveIdea({ uid, text, url, topicId, timing, source, audioUri: voice.uri });
    // Optimistic: clear right away; Firestore syncs in the background.
    setText('');
    setUrl('');
    setShowLink(false);
    voice.clear();
    setSavedNote(timing === 'none' ? 'Saved.' : 'Saved. Research is on its way.');
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setSavedNote(null), 2500);
    onSaved?.();
  };

  return (
    <View style={{ gap: space.md }}>
      <Field
        value={text}
        onChangeText={setText}
        placeholder="What's on your mind?"
        multiline
        autoFocus
        style={{ minHeight: 110, textAlignVertical: 'top' }}
        accessibilityLabel="Idea"
      />

      <Row>
        <Pressable
          onPress={voice.toggle}
          accessibilityRole="button"
          accessibilityLabel={voice.isRecording ? 'Stop recording' : 'Record a voice memo'}
          style={({ pressed }) => ({
            width: 56,
            height: 56,
            borderRadius: radius.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: voice.isRecording ? colors.amber : colors.accentSoft,
            opacity: pressed ? 0.7 : 1,
          })}>
          <Text style={{ fontSize: 22 }}>{voice.isRecording ? '■' : '🎙'}</Text>
        </Pressable>
        <Muted>
          {voice.isRecording
            ? `Listening… ${fmtDuration(voice.durationMs)} (tap to stop)`
            : voice.uri
              ? 'Voice memo ready. It will be transcribed after saving.'
              : 'Tap to talk instead'}
        </Muted>
        {voice.uri && !voice.isRecording ? <Chip label="Discard memo" onPress={voice.clear} /> : null}
      </Row>
      {voice.message ? <Muted>{voice.message}</Muted> : null}

      {showLink ? (
        <Field
          value={url}
          onChangeText={setUrl}
          placeholder="Link (optional)"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          accessibilityLabel="Link"
        />
      ) : (
        <Chip label="+ Add a link" onPress={() => setShowLink(true)} />
      )}

      <Label>Topic</Label>
      <Row>
        <Chip label="None" selected={topicId === null} onPress={() => pickTopic(null)} />
        {sorted.map((t) => (
          <Chip key={t.id} label={t.name} selected={topicId === t.id} onPress={() => pickTopic(t.id)} />
        ))}
        <Chip label="+ New topic" onPress={() => setNewTopicOpen((v) => !v)} />
      </Row>
      {newTopicOpen ? (
        <Row>
          <Field
            value={newTopic}
            onChangeText={setNewTopic}
            placeholder="Topic name"
            onSubmitEditing={addTopic}
            returnKeyType="done"
            style={{ flex: 1, minWidth: 180 }}
          />
          <Chip label="Add" onPress={addTopic} />
        </Row>
      ) : null}

      <Label>Research</Label>
      <Row>
        {TIMING_OPTIONS.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            selected={timing === o.value}
            onPress={() => setTiming(o.value)}
            accessibilityLabel={`${o.label}: ${o.hint}`}
          />
        ))}
      </Row>
      <Muted>{TIMING_OPTIONS.find((o) => o.value === timing)?.hint}</Muted>

      <Button label="Save" onPress={save} disabled={!ready} />
      {savedNote ? <Text style={[styles.body, { color: colors.accent, textAlign: 'center' }]}>{savedNote}</Text> : null}
    </View>
  );
}
