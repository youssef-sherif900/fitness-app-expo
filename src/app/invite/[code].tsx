import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ErrorState, Screen, Skeleton, Txt } from '@/components/ui';
import { Chip, ChipRow } from '@/components/Choice';
import { acceptInvite, declineInvite, getInvite, type CoachScope } from '@/api/endpoints';
import { SCOPE_LABELS, toggleScope } from '@/features/coaching/scopes';

/** Client: preview an invite (from the deep link fitness://invite/CODE or a typed code), choose what to share, accept or decline. */
export default function InviteScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const invite = useQuery({ queryKey: ['invite', code], queryFn: () => getInvite(code), retry: false });
  // null until the client changes something: then everything the invite asks for is selected.
  const [picked, setScopes] = useState<CoachScope[] | null>(null);
  const scopes = picked ?? invite.data?.scopes ?? [];

  const done = () => {
    void qc.invalidateQueries({ queryKey: ['me', 'trainers'] });
    router.replace('/(client)/coach');
  };
  const accept = useMutation({
    mutationFn: () => acceptInvite(code, scopes),
    onSuccess: done,
    onError: (e: Error) => Alert.alert("Couldn't accept invite", e.message),
  });
  const decline = useMutation({
    mutationFn: () => declineInvite(code),
    onSuccess: done,
    onError: (e: Error) => Alert.alert("Couldn't decline invite", e.message),
  });

  return (
    <Screen>
      <Button title="Back" variant="text" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(client)/coach'))} style={{ alignSelf: 'flex-start' }} />
      <Txt variant="title">Coaching invite</Txt>
      {invite.isLoading ? (
        <Skeleton h={160} />
      ) : invite.isError ? (
        <ErrorState message={(invite.error as Error).message} onRetry={() => void invite.refetch()} />
      ) : invite.data ? (
        <Card>
          <Txt variant="big">{invite.data.trainer.name}</Txt>
          <Txt>wants to coach you. Choose what they can see:</Txt>
          {invite.data.scopes.length ? (
            <ChipRow>
              {invite.data.scopes.map((s) => (
                <Chip key={s} label={SCOPE_LABELS[s]} selected={scopes.includes(s)} onPress={() => setScopes(toggleScope(scopes, s))} />
              ))}
            </ChipRow>
          ) : (
            <Txt variant="muted">This invite does not ask for access to your data.</Txt>
          )}
          <Txt variant="muted">You can change this, pause or end coaching at any time from the Coach tab.</Txt>
          <Button title="Accept" loading={accept.isPending} disabled={decline.isPending} onPress={() => accept.mutate()} />
          <Button title="Decline" variant="text" loading={decline.isPending} disabled={accept.isPending} onPress={() => decline.mutate()} />
        </Card>
      ) : null}
    </Screen>
  );
}
