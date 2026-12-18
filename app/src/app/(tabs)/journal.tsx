import type { JournalEntry } from '@shared/model';
import { limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { Text } from 'react-native';

import { dateKey, dayLabel } from '@/logic/dates';
import { capturedOn, doneTodayLines } from '@/logic/grouping';
import { ideaTitle } from '@/logic/idea';
import { callables } from '@/services/firebase';
import { refs } from '@/services/paths';
import { useSession, useUid } from '@/services/session';
import { Button, Card, Chip, Field, Label, Muted, Row, Screen, styles } from '@/ui/components';

const PROMPT = 'What did you get done today, and how did it feel?';
const MOODS: { value: 1 | 2 | 3 | 4 | 5; label: string }[] = [
  { value: 1, label: 'Heavy' },
  { value: 2, label: 'Meh' },
  { value: 3, label: 'Okay' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Great' },
];

export default function JournalTab() {
  const uid = useUid();
  const { ideas, timeZone } = useSession();
  const today = dateKey(Date.now(), timeZone);
  const todays = useMemo(() => capturedOn(ideas, today, timeZone), [ideas, today, timeZone]);
  const [answer, setAnswer] = useState('');
  const [mood, setMood] = useState<1 | 2 | 3 | 4 | 5 | undefined>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [entries, setEntries] = useState<JournalEntry[]>([]);

  useEffect(
    () =>
      onSnapshot(
        query(refs.journal(uid), orderBy('date', 'desc'), limit(60)),
        (s) => setEntries(s.docs.map((d) => d.data() as JournalEntry)),
        (e) => console.warn('[journal]', e),
      ),
    [uid],
  );
  const todaysEntry = entries.find((e) => e.date === today);

  const submit = async () => {
    if (!answer.trim()) return;
    setBusy(true);
    setNote(null);
    try {
      await callables.writeJournalEntry({
        date: today,
        rawAnswer: answer.trim(),
        mood,
        doneToday: doneTodayLines(todays),
      });
      setAnswer('');
      setMood(undefined);
      setNote('Saved. Nice work today.');
    } catch (e) {
      console.warn('[journal] write', e);
      setNote("Couldn't save just now. Your words are still here; try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Text style={styles.title}>{PROMPT}</Text>
      {todaysEntry ? <Muted>You checked in today already. Adding more will update today's entry.</Muted> : null}
      <Field
        value={answer}
        onChangeText={setAnswer}
        placeholder="A few words is plenty."
        multiline
        style={{ minHeight: 120, textAlignVertical: 'top' }}
        accessibilityLabel="Journal answer"
      />
      <Label>How did it feel?</Label>
      <Row>
        {MOODS.map((m) => (
          <Chip key={m.value} label={m.label} selected={mood === m.value} onPress={() => setMood(m.value)} />
        ))}
      </Row>
      <Button label="Save check-in" onPress={submit} busy={busy} disabled={!answer.trim()} />
      {note ? <Muted>{note}</Muted> : null}

      {todays.length > 0 ? (
        <Card>
          <Label>Captured today</Label>
          {todays.map((i) => (
            <Text key={i.id} style={styles.body} numberOfLines={2}>
              • {ideaTitle(i)}
            </Text>
          ))}
        </Card>
      ) : null}

      {entries.length > 0 ? <Label>Past entries</Label> : null}
      {entries.map((e) => (
        <Card key={e.date}>
          <Muted>
            {dayLabel(e.date, today)}
            {e.mood ? ` · ${MOODS.find((m) => m.value === e.mood)?.label ?? ''}` : ''}
          </Muted>
          <Text style={styles.body}>{e.entry || e.rawAnswer}</Text>
        </Card>
      ))}
    </Screen>
  );
}
