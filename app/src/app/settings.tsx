import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { normalizeHHmm } from '@/logic/dates';
import { settingsPatch } from '@/logic/profile';
import { deviceTimeZone, useSession } from '@/services/session';
import { Button, Card, Chip, Field, Label, Muted, Row, Screen, styles } from '@/ui/components';

export default function Settings() {
  const { profile, user, updateProfile, signOut } = useSession();
  const [eveningTime, setEveningTime] = useState('');
  const [timeZone, setTimeZone] = useState('');
  const [budget, setBudget] = useState('');
  const [about, setAbout] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const deviceTz = deviceTimeZone();

  useEffect(() => {
    if (!profile) return;
    setEveningTime(profile.eveningTime);
    setTimeZone(profile.timeZone);
    setBudget(String(profile.monthlyBudgetUsd));
    setAbout(profile.about ?? '');
  }, [profile]);

  const save = async () => {
    const res = settingsPatch({
      eveningTime: normalizeHHmm(eveningTime) ?? eveningTime,
      timeZone,
      monthlyBudget: budget,
      about,
    });
    if (!res.ok) return setNote(res.message);
    setBusy(true);
    try {
      await updateProfile(res.patch);
      setNote('Saved.');
    } catch (e) {
      console.warn('[settings]', e);
      setNote("Couldn't save just now. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Muted>
        Signed in {user?.isAnonymous ? 'as a dev guest (emulators)' : `as ${user?.email ?? user?.displayName ?? ''}`}
      </Muted>

      <Label>Evening time</Label>
      <Muted>When research is ready to read and the journal prompt arrives (24-hour, like 20:30).</Muted>
      <Field
        value={eveningTime}
        onChangeText={setEveningTime}
        placeholder="20:30"
        keyboardType="numbers-and-punctuation"
      />

      <Label>Time zone</Label>
      <Row>
        <Text style={styles.body}>{timeZone || deviceTz}</Text>
        {timeZone !== deviceTz ? (
          <Chip label={`Use device (${deviceTz})`} onPress={() => setTimeZone(deviceTz)} />
        ) : null}
      </Row>

      <Label>Monthly research budget (USD)</Label>
      <Field value={budget} onChangeText={setBudget} keyboardType="decimal-pad" placeholder="10" />
      {profile ? (
        <Muted>
          Spent so far in {profile.spendMonth}: ${profile.monthSpendUsd.toFixed(2)}
        </Muted>
      ) : null}

      <Label>About me</Label>
      <Muted>A few lines that help research fit you (work, interests, what you already know).</Muted>
      <Field value={about} onChangeText={setAbout} multiline style={{ minHeight: 100, textAlignVertical: 'top' }} />

      <Button label="Save settings" onPress={save} busy={busy} />
      {note ? <Muted>{note}</Muted> : null}

      <Card style={{ marginTop: 24 }}>
        <Button kind="secondary" label="Sign out" onPress={() => signOut()} />
      </Card>
    </Screen>
  );
}
