import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Screen, Txt, Card, Button, Input, Empty, ErrorState, Skeleton } from '@/components/ui';
import { Chip, ChipRow } from '@/components/Choice';
import { listMyTrainers, setTrainerLink, updateTrainerScopes, type CoachLink } from '@/api/endpoints';
import { ALL_SCOPES, SCOPE_LABELS, toggleScope } from '@/features/coaching/scopes';

function MyCoach({ link }: { link: CoachLink }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['me', 'trainers'] });
  const onError = (e: Error) => Alert.alert("Couldn't update coaching", e.message);
  const scopes = useMutation({ mutationFn: (s: typeof link.scopes) => updateTrainerScopes(link.id, s), onSuccess: refresh, onError });
  const action = useMutation({ mutationFn: (a: 'pause' | 'resume' | 'revoke') => setTrainerLink(link.id, a), onSuccess: refresh, onError });
  const paused = link.status === 'paused';

  const confirmEnd = () =>
    Alert.alert('End coaching?', `${link.trainer.name} will lose access to your data and chat. This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'End coaching', style: 'destructive', onPress: () => action.mutate('revoke') },
    ]);

  return (
    <Card>
      <Txt variant="big">{link.trainer.name}</Txt>
      <Txt variant="muted">{paused ? 'Paused: your coach cannot see your data.' : 'Your coach'}</Txt>
      <Txt variant="label">What your coach can see</Txt>
      <ChipRow>
        {ALL_SCOPES.map((s) => (
          <Chip key={s} label={SCOPE_LABELS[s]} selected={link.scopes.includes(s)} onPress={() => scopes.mutate(toggleScope(link.scopes, s))} />
        ))}
      </ChipRow>
      <Button
        title={paused ? 'Resume coaching' : 'Pause coaching'}
        variant="secondary"
        loading={action.isPending && action.variables !== 'revoke'}
        onPress={() => action.mutate(paused ? 'resume' : 'pause')}
      />
      <Button title="End coaching" variant="text" loading={action.isPending && action.variables === 'revoke'} onPress={confirmEnd} />
    </Card>
  );
}

export default function Coach() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const links = useQuery({ queryKey: ['me', 'trainers'], queryFn: listMyTrainers });
  const trimmed = code.trim().toUpperCase();

  return (
    <Screen>
      <Txt variant="title">Coach</Txt>
      {links.isLoading ? (
        <Skeleton h={160} />
      ) : links.isError ? (
        <ErrorState message={(links.error as Error).message} onRetry={() => void links.refetch()} />
      ) : links.data?.length ? (
        links.data.map((l) => <MyCoach key={l.id} link={l} />)
      ) : (
        <>
          <Empty title="No coach yet" hint="Ask your coach for an invite code or link." />
          <Card>
            <Input label="Invite code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} placeholder="e.g. K7QM2XPA" />
            <Button title="Continue" disabled={trimmed.length < 4} onPress={() => router.push({ pathname: '/invite/[code]', params: { code: trimmed } })} />
          </Card>
        </>
      )}
    </Screen>
  );
}
