import React, { useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Empty, ErrorState, Screen, Skeleton, Txt } from '@/components/ui';
import { Chip, ChipRow } from '@/components/Choice';
import { cancelInvite, createInvite, listInvites, type CoachInvite, type CoachScope } from '@/api/endpoints';
import { ALL_SCOPES, SCOPE_LABELS, toggleScope } from '@/features/coaching/scopes';

const shareInvite = (i: CoachInvite) =>
  Share.share({ message: `Join me as your coach on the fitness app.\nInvite code: ${i.code}\n${i.link}` });

/** Trainer: create an invite (choosing what to ask access to), share it, and cancel unused ones. */
export default function Invites() {
  const router = useRouter();
  const qc = useQueryClient();
  const [scopes, setScopes] = useState<CoachScope[]>(ALL_SCOPES);
  const invites = useQuery({ queryKey: ['trainer', 'invites'], queryFn: listInvites });

  const create = useMutation({
    mutationFn: () => createInvite(scopes),
    onSuccess: (i) => {
      void qc.invalidateQueries({ queryKey: ['trainer', 'invites'] });
      void shareInvite(i);
    },
    onError: (e: Error) => Alert.alert("Couldn't create invite", e.message),
  });
  const cancel = useMutation({
    mutationFn: cancelInvite,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trainer', 'invites'] }),
    onError: (e: Error) => Alert.alert("Couldn't cancel invite", e.message),
  });

  return (
    <Screen>
      <Button title="Back" variant="text" onPress={() => router.back()} style={{ alignSelf: 'flex-start' }} />
      <Txt variant="title">Invite a client</Txt>

      <Card>
        <Txt variant="label">Ask access to</Txt>
        <ChipRow>
          {ALL_SCOPES.map((s) => (
            <Chip key={s} label={SCOPE_LABELS[s]} selected={scopes.includes(s)} onPress={() => setScopes(toggleScope(scopes, s))} />
          ))}
        </ChipRow>
        <Txt variant="muted">The client can grant less when they accept.</Txt>
        <Button title="Create and share invite" loading={create.isPending} onPress={() => create.mutate()} />
      </Card>

      <Txt variant="label">Open invites</Txt>
      {invites.isLoading ? (
        <Skeleton h={80} />
      ) : invites.isError ? (
        <ErrorState message={(invites.error as Error).message} onRetry={() => void invites.refetch()} />
      ) : !invites.data?.length ? (
        <Empty title="No open invites" hint="Invites expire after 7 days." />
      ) : (
        invites.data.map((i) => (
          <Card key={i.id}>
            <Txt variant="big" selectable>{i.code}</Txt>
            <Txt variant="muted">
              {i.scopes.map((s) => SCOPE_LABELS[s]).join(', ') || 'No data access'}
              {i.expires_at ? ` · expires ${new Date(i.expires_at).toLocaleDateString()}` : ''}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Share" variant="secondary" onPress={() => void shareInvite(i)} style={{ flex: 1 }} />
              <Button title="Cancel" variant="text" loading={cancel.isPending && cancel.variables === i.id} onPress={() => cancel.mutate(i.id)} style={{ flex: 1 }} />
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}
