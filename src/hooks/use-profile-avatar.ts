import { useMemo } from 'react';

import { API_ENABLED, useGetMeQuery, useGetProvidersQuery } from '@/api';
import { recordOf, rowsOf, textOf } from '@/api/mappers';
import { apiMediaUri } from '@/api/media';
import type { ApiRecord } from '@/api/types';
import { useApp } from '@/flow2/state/app';
import { useApp as useSession } from '@/state/store';

function media(value?: string | null) {
  const uri = apiMediaUri(value?.trim() || undefined);
  if (!uri || uri.toLowerCase() === 'null' || /^https?:\/\/[^/\s]+\/data:/i.test(uri)) return undefined;
  return uri;
}

function providerName(row: ApiRecord) {
  return (textOf(row, 'business_name', 'display_name', 'name') || '').trim().toLowerCase();
}

export function useProfileAvatarUri() {
  const { customerAccount, onboarding } = useApp();
  const { session, restored } = useSession();
  const signedIn = API_ENABLED && restored && session.signedIn;
  const vendorReady = signedIn && (session.vendorProfileComplete === 1 || session.hasProviderProfile || Boolean(onboarding.profileName.trim()));
  const meQuery = useGetMeQuery(session.accountId, { skip: !signedIn || session.accountId === undefined });
  const providersQuery = useGetProvidersQuery(undefined, { skip: !vendorReady });
  const ownName = (onboarding.profileName || onboarding.company || '').trim().toLowerCase();

  return useMemo(() => {
    const ownLogo = vendorReady && ownName
      ? rowsOf(providersQuery.data).find((row) => providerName(row) === ownName || (textOf(row, 'business_name') || '').trim().toLowerCase() === ownName)
      : undefined;
    const me = recordOf(meQuery.data, 'user', 'profile') ?? meQuery.data ?? null;
    return media(onboarding.profileImageUri)
      || media(textOf(ownLogo ?? null, 'logo', 'photo'))
      || media(customerAccount?.photo)
      || media(session.photo)
      || media(textOf(me, 'photo', 'avatar', 'profile_image', 'profile_photo', 'image', 'logo'));
  }, [customerAccount?.photo, meQuery.data, onboarding.profileImageUri, ownName, providersQuery.data, session.photo, vendorReady]);
}
