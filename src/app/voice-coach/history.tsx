import React from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button, Card, Empty, ErrorState, Screen, Skeleton, Txt } from '@/components/ui';
import { listVoiceCalls } from '@/api/endpoints';
import type { VoiceCall } from '@/api/types';
import { callStatusLabel, callWhen, formatDuration, isLiveCall } from '@/features/voice-coach/labels';

function CallRow({ call }: { call: VoiceCall }) {
  const router = useRouter();
  const live = isLiveCall(call.status);
  const meta = [
    callWhen(call),
    call.duration_s != null ? formatDuration(call.duration_s) : null,
    call.adherence_score != null ? `Adherence ${call.adherence_score}/100` : null,
    call.roast_level != null ? `Roast ${call.roast_level}/3` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const card = (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Txt style={{ fontWeight: '600' }}>{callStatusLabel(call.status)}</Txt>
        {call.safety_flag ? <Txt variant="muted">Safety flag</Txt> : null}
      </View>
      <Txt variant="muted">{meta || 'No details yet'}</Txt>
      {call.summary ? (
        <Txt variant="muted" numberOfLines={3}>
          {call.summary}
        </Txt>
      ) : null}
      <Txt variant="muted">{live ? 'Tap to resume this call.' : 'Tap to view details.'}</Txt>
    </Card>
  );

  const label = live
    ? `Resume ${callStatusLabel(call.status).toLowerCase()} call`
    : `View details for ${callStatusLabel(call.status).toLowerCase()} call`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() =>
        live
          ? router.push({ pathname: '/voice-coach/call/[id]', params: { id: call.id } })
          : router.push({ pathname: '/voice-coach/call/[id]/summary', params: { id: call.id } })
      }
      style={{ minHeight: 44 }}
    >
      {card}
    </Pressable>
  );
}

export default function VoiceCallHistory() {
  const router = useRouter();
  const history = useInfiniteQuery({
    queryKey: ['voice-calls', 'history'],
    queryFn: ({ pageParam }) => listVoiceCalls({ per_page: 20, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  const items = history.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Screen>
      <Button
        title="Back"
        variant="text"
        onPress={() => router.back()}
        style={{ alignSelf: 'flex-start' }}
      />
      <Txt variant="title">Call history</Txt>
      <Txt variant="muted">Every call your AI coach has placed, newest first.</Txt>

      {history.isLoading ? (
        <>
          <Skeleton h={80} />
          <Skeleton h={80} />
          <Skeleton h={80} />
        </>
      ) : null}

      {history.isError ? (
        <ErrorState
          message={(history.error as Error).message}
          onRetry={() => void history.refetch()}
        />
      ) : null}

      {history.isSuccess && items.length === 0 ? (
        <Empty
          title="No calls yet"
          hint="Press “Call me now” on the Coach tab to start your first conversation."
          action={
            <Button
              title="Go to coach"
              variant="secondary"
              onPress={() => router.replace('/(client)/coach')}
            />
          }
        />
      ) : null}

      {items.map((call) => (
        <CallRow key={call.id} call={call} />
      ))}

      {history.hasNextPage ? (
        <Button
          title={history.isFetchingNextPage ? 'Loading…' : 'Load more'}
          variant="secondary"
          onPress={() => void history.fetchNextPage()}
          loading={history.isFetchingNextPage}
        />
      ) : null}
    </Screen>
  );
}
