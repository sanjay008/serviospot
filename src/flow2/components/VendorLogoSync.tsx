import { useEffect } from 'react';

import { API_ENABLED, useGetVendorImagesQuery, useGetVendorProfileQuery } from '@/api';
import { vendorNames } from '@/api/mappers';
import { parseVendorImages } from '@/api/vendorImages';
import { useApp } from '@/flow2/state/app';
import { useApp as useSession } from '@/state/store';

export function VendorLogoSync() {
  const { onboarding, patchOnboarding } = useApp();
  const { session, restored } = useSession();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;
  const imagesQuery = useGetVendorImagesQuery(undefined, { skip: !enabled });
  const profileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const ready = Boolean(imagesQuery.data || profileQuery.data);
  const logo = ready ? (parseVendorImages(imagesQuery.data, profileQuery.data).logo || '') : '';
  const names = ready ? vendorNames(profileQuery.data, undefined) : { profileName: '', company: '' };

  useEffect(() => {
    if (!enabled || !ready) return;
    const patch: { profileImageUri?: string; profileName?: string; company?: string } = {};
    if ((logo || '') !== (onboarding.profileImageUri || '')) patch.profileImageUri = logo;
    if (names.profileName && names.profileName !== onboarding.profileName) patch.profileName = names.profileName;
    if (names.company && names.company !== onboarding.company) patch.company = names.company;
    if (patch.profileImageUri !== undefined || patch.profileName || patch.company) patchOnboarding(patch);
  }, [enabled, logo, names.company, names.profileName, onboarding.company, onboarding.profileImageUri, onboarding.profileName, patchOnboarding, ready]);

  return null;
}
