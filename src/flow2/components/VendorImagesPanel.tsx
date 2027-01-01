import { VendorGallery } from './VendorGallery';
import { pickVendorImage } from '@/flow2/data/pickVendorImage';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  useDeleteVendorImageMutation,
  useGetVendorDashboardQuery,
  useGetVendorImagesQuery,
  useGetVendorProfileQuery,
  useUploadVendorImagesMutation,
} from '@/api';
import { isUpgradeRequired, planFeaturesOf } from '@/payments/planFeatures';
import { UpgradePrompt } from '@/flow2/components/UpgradePrompt';
import {
  cropToPortrait,
  DEFAULT_IMAGE_SPEC,
  isPortrait916,
  parseUploadReply,
  parseVendorImages,
  prepareImage,
  rejectReason,
  type PreparedImage,
} from '@/api/vendorImages';
import type { VendorGalleryImage } from '@/api/types';
import { Button } from '@/flow2/components/Button';
import { Icon } from '@/flow2/components/Icon';
import { Notice } from '@/flow2/components/Notice';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, radius } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';

type RejectedItem = PreparedImage & { key: string; reason: string; replaceId?: number };
type PendingItem = { key: string; uri: string };

const GRID_GAP = 8;
const GRID_COLUMNS = 3;

export function VendorImagesPanel({
  enabled,
  fallback,
  galleryOnly = false,
  onLogoChange,
}: {
  galleryOnly?: boolean;
  enabled: boolean;
  fallback?: unknown;
  onLogoChange?: (uri: string) => void;
}) {
  const ui = useUiText();
  const type = useType();
  const [gridWidth, setGridWidth] = useState(0);
  const tileWidth = gridWidth > 0 ? Math.floor((gridWidth - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS) : 72;
  const tileStyle = { width: tileWidth, height: Math.round(tileWidth * 16 / 9) };
  const imagesQuery = useGetVendorImagesQuery(undefined, { skip: !enabled });
  const profileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const dashboardQuery = useGetVendorDashboardQuery(undefined, { skip: !enabled });
  const features = planFeaturesOf(imagesQuery.data, profileQuery.data, dashboardQuery.data, fallback);
  const headerCustom = features.present ? features.headerMode === 'custom' : true;
  const galleryOn = features.galleryEnabled;
  const [uploadVendorImages, uploadState] = useUploadVendorImagesMutation();
  const [deleteVendorImage, deleteState] = useDeleteVendorImageMutation();
  const images = useMemo(() => parseVendorImages(imagesQuery.data, fallback), [fallback, imagesQuery.data]);
  const spec = images.spec ?? DEFAULT_IMAGE_SPEC;
  const maxImages = images.max_images ?? spec.max_images ?? 10;
  const remaining = images.remaining ?? Math.max(0, maxImages - (images.gallery?.length ?? 0));
  const tolerance = spec.tolerance ?? DEFAULT_IMAGE_SPEC.tolerance;
  const specMessage = ui(spec.message || DEFAULT_IMAGE_SPEC.message);
  const insets = useSafeAreaInsets();
  const [expanded, setExpanded] = useState<'logo' | 'header' | null>(null);
  const close = () => {
    setSheetOpen(false);
    setExpanded(null);
  };

  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetScrollRef = useRef<ScrollView>(null);
  const [rejected, setRejected] = useState<RejectedItem[]>([]);
  const [pending, setPending] = useState<PendingItem[]>([]);
  const rejectSeq = useRef(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [picking, setPicking] = useState(false);
  const busy = imagesQuery.isLoading || picking || uploadState.isLoading || deleteState.isLoading;

  const fail = (cause: unknown, fallbackMessage: string) => {
    const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' && cause.message.trim()
      ? cause.message
      : fallbackMessage;
    setError(isUpgradeRequired(cause) ? ui('Upgrade your plan to use this feature.') : message);
  };

  const pickOne = async (kind: 'logo' | 'header') => {
    if (!enabled || busy) return;
    setError('');
    setPicking(true);
    setNotice('');
    try {
      const prepared = await pickVendorImage(kind, ui('Allow photo access in Settings, then try again.'));
      if (!prepared) return;
      await uploadVendorImages(kind === 'logo' ? { logo: prepared.dataUri } : { header_image: prepared.dataUri }).unwrap();
      if (kind === 'logo') onLogoChange?.(prepared.uri);
      setExpanded(null);
      setNotice(kind === 'logo' ? ui('Profile logo saved.') : ui('Header image saved.'));
    } catch (cause) {
      fail(cause, ui('Could not upload images. Try again.'));
    } finally {
      setPicking(false);
    }
  };

  const removeBrand = async (kind: 'logo' | 'header_image') => {
    if (!enabled || busy) return;
    setError('');
    try {
      await deleteVendorImage({ type: kind }).unwrap();
      if (kind === 'logo') onLogoChange?.('');
      setExpanded(null);
      setNotice(kind === 'logo' ? ui('Profile logo removed.') : ui('Header image removed.'));
    } catch (cause) {
      fail(cause, ui('Could not delete image. Try again.'));
    }
  };

  const uploadGallery = async (items: PreparedImage[], replaceId?: number) => {
    const reply = parseUploadReply(await uploadVendorImages({
      images: items.map((item) => item.dataUri),
      ...(replaceId ? { replace_image_id: replaceId } : {}),
    }).unwrap());
    const nextRejected: RejectedItem[] = [];
    for (const item of reply.rejected ?? []) {
      const source = items[item.index ?? nextRejected.length] ?? items[0];
      if (!source) continue;
      nextRejected.push({
        ...source,
        key: `${source.uri}-${item.index ?? nextRejected.length}-${++rejectSeq.current}`,
        reason: rejectReason(item, ui('Image rejected: must be 9:16 portrait.')),
        replaceId,
      });
    }
    items.forEach((item, index) => {
      if ((reply.rejected ?? []).some((row) => row.index === index)) return;
      if (isPortrait916(item.width, item.height, tolerance)) return;
      if (nextRejected.some((row) => row.uri === item.uri)) return;
      nextRejected.push({
        ...item,
        key: `${item.uri}-${index}-local`,
        reason: ui('Image rejected: must be 9:16 portrait.'),
        replaceId,
      });
    });
    setRejected((current) => [...current.filter((row) => !items.some((item) => item.uri === row.uri)), ...nextRejected]);
    if (nextRejected.length) setNotice(ui('Image rejected'));
    else setNotice(ui('Gallery images saved.'));
    return reply;
  };

  const pickGallery = async (replaceId?: number) => {
    if (!enabled || busy) return;
    setError('');
    if (!replaceId && remaining <= 0) {
      setError(ui('Gallery is full. Delete an image to add another.'));
      return;
    }
    setPicking(true);
    setNotice('');
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted && permission.status === 'denied' && !permission.canAskAgain) {
        setError(ui('Allow photo access in Settings, then try again.'));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: !replaceId,
        selectionLimit: replaceId ? 1 : remaining,
        quality: 0.7,
      });
      if (result.canceled || !result.assets.length) return;
      const assets = result.assets.slice(0, replaceId ? 1 : remaining);
      setPending(assets.map((asset, index) => ({ key: `${asset.uri}-${index}`, uri: asset.uri })));
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          sheetScrollRef.current?.scrollToEnd({ animated: false });
          resolve();
        });
      });
      const prepared: PreparedImage[] = [];
      for (const asset of assets) {
        prepared.push(await prepareImage(asset.uri, asset.fileName ?? undefined, asset.base64, asset.mimeType, asset.height));
      }
      const valid = prepared.filter((item) => isPortrait916(item.width, item.height, tolerance));
      const invalid = prepared.filter((item) => !isPortrait916(item.width, item.height, tolerance));
      if (valid.length) {
        try {
          await uploadGallery(valid, replaceId);
        } catch (cause) {
          setRejected((current) => [
            ...current,
            ...valid.map((item) => ({
              ...item,
              replaceId,
              key: `${item.uri}-failed-${++rejectSeq.current}`,
              reason: ui('Could not upload images. Try again.'),
            })),
          ]);
          fail(cause, ui('Could not upload images. Try again.'));
        }
      }
      if (invalid.length) {
        setRejected((current) => [
          ...current,
          ...invalid.map((item) => ({
            ...item,
            replaceId,
            key: `${item.uri}-invalid-${++rejectSeq.current}`,
            reason: ui('Image rejected: must be 9:16 portrait.'),
          })),
        ]);
        setNotice(ui('Image rejected'));
      }
    } catch (cause) {
      fail(cause, ui('Could not upload images. Try again.'));
    } finally {
      setPending([]);
      setPicking(false);
      requestAnimationFrame(() => sheetScrollRef.current?.scrollToEnd({ animated: false }));
    }
  };

  const cropRejected = async (item: RejectedItem) => {
    if (busy) return;
    setError('');
    setPicking(true);
    try {
      const cropped = isPortrait916(item.width, item.height, tolerance)
        ? item
        : await cropToPortrait(item.uri, item.width, item.height, item.name);
      if (!isPortrait916(cropped.width, cropped.height, tolerance)) {
        setError(ui('Image rejected: must be 9:16 portrait.'));
        return;
      }
      await uploadGallery([cropped], item.replaceId);
      setRejected((current) => current.filter((row) => row.key !== item.key));
    } catch (cause) {
      fail(cause, ui('Could not crop this image. Try again.'));
    } finally {
      setPicking(false);
    }
  };

  const cropSaved = async (image: VendorGalleryImage) => {
    if (busy) return;
    setError('');
    setPicking(true);
    try {
      const cropped = await cropToPortrait(image.url, image.width ?? 0, image.height ?? 0);
      await uploadGallery([cropped], image.id);
    } catch (cause) {
      fail(cause, ui('Could not crop this image. Try again.'));
    } finally {
      setPicking(false);
    }
  };

  const deleteSaved = async (imageId: number) => {
    if (busy) return;
    setError('');
    try {
      await deleteVendorImage({ image_id: imageId }).unwrap();
      setNotice(ui('Image deleted.'));
    } catch (cause) {
      fail(cause, ui('Could not delete image. Try again.'));
    }
  };

  const gallery = images.gallery ?? [];
  const actions = [
    { kind: 'logo' as const, label: ui('Profile image'), add: ui('Add profile image'), uri: images.logo || images.photo },
    ...(headerCustom ? [{ kind: 'header' as const, label: ui('Header image'), add: ui('Add header image'), uri: images.header_image }] : []),
  ];
  const count = gallery.length;
  const hasTiles = count > 0 || pending.length > 0 || rejected.length > 0;

  return (
    <View style={styles.wrap}>
      {galleryOnly && galleryOn ? <VendorGallery images={gallery} limit={maxImages} /> :
        <Text style={[styles.title, { fontSize: type.sectionTitle }]}>{ui('Profile images')}</Text>}
      {galleryOnly && !galleryOn ? (
        <UpgradePrompt title={ui('Gallery')} body={ui('Upgrade your plan to add gallery images.')} source={imagesQuery.data ?? profileQuery.data} />
      ) : (
      <Button
        label={ui(galleryOnly ? 'Manage gallery' : 'Upload images')}
        onPress={() => { setNotice(''); setError(''); setSheetOpen(true); }}
        disabled={!enabled}
        loading={busy}
      />
      )}

      <Modal visible={sheetOpen} animationType="slide" transparent onRequestClose={close}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
          <View style={styles.sheet}>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={[styles.sheetTitle, { fontSize: type.cardTitle }]}>{ui(galleryOnly ? 'Manage gallery' : 'Profile images')}</Text>
              {busy && <ActivityIndicator color={palette.accentDark} />}
              <Pressable accessibilityRole="button" accessibilityLabel={ui('Close')} onPress={close} style={styles.close}>
                <Icon name="close" size={20} color={palette.ink} />
              </Pressable>
            </View>
            <ScrollView ref={sheetScrollRef} style={styles.scroll}
              contentContainerStyle={[styles.sheetBody, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
              {!galleryOnly && actions.map(({ kind, label, add, uri }) => {
                const open = !!uri && expanded === kind;
                return (
                  <View key={kind} style={[styles.option, open && styles.selected]}>
                    <Pressable accessibilityRole="button" disabled={busy || !enabled}
                      accessibilityState={uri ? { expanded: open } : undefined}
                      style={styles.optionRow}
                      onPress={() => uri ? setExpanded(open ? null : kind) : void pickOne(kind)}>
                      <View style={[styles.preview, kind === 'logo' && styles.round]}>
                        {uri ? <Image source={{ uri }} contentFit={kind === 'logo' ? 'contain' : 'cover'} style={StyleSheet.absoluteFill} /> :
                          <Icon name={kind === 'logo' ? 'person' : 'photo'} size={23} color={palette.accentDark} />}
                      </View>
                      <Text style={[styles.optionTitle, { fontSize: type.secondary }]}>{uri ? label : add}</Text>
                      <Icon name={open ? 'minus' : uri ? 'edit' : 'plus'} color={palette.accentDark} size={19} />
                    </Pressable>
                    {open && (
                      <View style={styles.manage}>
                        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void pickOne(kind)} style={styles.manageButton}>
                          <Text style={[styles.action, { fontSize: type.small }]}>{ui('Change photo')}</Text>
                        </Pressable>
                        <Pressable accessibilityRole="button" disabled={busy} style={styles.manageButton}
                          onPress={() => void removeBrand(kind === 'logo' ? 'logo' : 'header_image')}>
                          <Text style={[styles.action, { color: palette.danger, fontSize: type.small }]}>{ui('Remove')}</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })}
              {galleryOn ? (
              <Pressable accessibilityRole="button" disabled={!enabled || busy || remaining <= 0}
                onPress={() => { setExpanded(null); void pickGallery(); }}
                style={[styles.option, styles.optionRow, styles.galleryOption]}>
                <View style={styles.galleryIcon}><Icon name="photo" size={23} color={palette.white} /></View>
                <View style={styles.copy}>
                  <Text style={[styles.optionTitle, { fontSize: type.secondary }]}>{remaining > 0 ? ui('Add other images') : ui('Other images')}</Text>
                  <Text style={[styles.hint, { fontSize: type.small, lineHeight: type.small + 5 }]}>{specMessage}</Text>
                </View>
                <Text style={[styles.count, { fontSize: type.small }]}>{count}/{maxImages}</Text>
              </Pressable>
              ) : (
                <UpgradePrompt title={ui('Gallery')} body={ui('Upgrade your plan to add gallery images.')} source={imagesQuery.data ?? profileQuery.data} />
              )}

              {galleryOn && hasTiles && (
                <View style={styles.grid} onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}>
                  {gallery.map((image) => {
                    const wrongSize = image.width && image.height ? !isPortrait916(image.width, image.height, tolerance) : false;
                    return (
                      <View key={image.id} style={[styles.tile, tileStyle, wrongSize && styles.tileRejected]}>
                        <Image source={{ uri: image.url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                        {wrongSize ? (
                          <View style={styles.rejectBadge}>
                            <Icon name="warning" color={palette.white} size={12} />
                          </View>
                        ) : null}
                        <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel={ui('Replace image')}
                          onPress={() => void pickGallery(image.id)} style={styles.replaceAction}>
                          <Icon name="refresh" color={palette.white} size={18} />
                        </Pressable>
                        <View style={styles.tileActions}>
                          {wrongSize ? (
                            <Pressable accessibilityRole="button" accessibilityLabel={ui('Crop to 9:16')} onPress={() => void cropSaved(image)} style={styles.tileAction}>
                              <Icon name="edit" color={palette.white} size={12} />
                            </Pressable>
                          ) : null}
                          <Pressable accessibilityRole="button" accessibilityLabel={ui('Delete image')} onPress={() => void deleteSaved(image.id)} style={styles.tileAction}>
                            <Icon name="trash" color={palette.white} size={12} />
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                  {pending.map((item) => (
                    <View key={item.key} style={[styles.tile, tileStyle]}>
                      <Image source={{ uri: item.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    </View>
                  ))}
                  {rejected.map((item) => (
                    <View key={item.key} style={[styles.tile, tileStyle, styles.tileRejected]}>
                      <Image source={{ uri: item.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                      <View style={styles.rejectBadge}>
                        <Icon name="warning" color={palette.white} size={12} />
                      </View>
                      <View style={styles.rejectCopy}>
                        <Text style={[styles.rejectText, { fontSize: type.micro }]} numberOfLines={3}>{item.reason}</Text>
                      </View>
                      <View style={styles.tileActions}>
                        <Pressable accessibilityRole="button" disabled={busy}
                          accessibilityLabel={ui(isPortrait916(item.width, item.height, tolerance) ? 'Try again' : 'Crop to 9:16')}
                          onPress={() => void cropRejected(item)} style={styles.tileAction}>
                          <Icon name={isPortrait916(item.width, item.height, tolerance) ? 'refresh' : 'edit'} color={palette.white} size={16} />
                        </Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel={ui('Delete image')} onPress={() => setRejected((current) => current.filter((row) => row.key !== item.key))} style={styles.tileAction}>
                          <Icon name="trash" color={palette.white} size={12} />
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </View>
              )}
              {rejected.length ? <Notice tone="error" title={ui('Image rejected')} body={[...new Set(rejected.map(item => item.reason))].join('\n')} /> : null}
              {notice && !rejected.length ? <Notice tone="success" body={notice} /> : null}
              {error ? <Notice tone="error" body={error} /> : null}
              {imagesQuery.isError ? <Notice tone="error" body={ui('Could not load profile images. Pull down to retry.')} /> : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  title: { color: palette.ink, fontWeight: '800' },
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: palette.overlay },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '90%', backgroundColor: palette.surface, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, overflow: 'hidden' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: palette.line },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.well, borderRadius: radius.full },
  scroll: { flexShrink: 1 },
  sheetBody: { padding: 16, gap: 12 },
  option: { borderRadius: radius.xl, borderColor: palette.line, borderWidth: 1, backgroundColor: palette.surface },
  selected: { borderColor: palette.accent },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  preview: { width: 48, height: 42, borderRadius: radius.md, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  round: { height: 48, borderRadius: radius.full },
  optionTitle: { flexShrink: 1, flexGrow: 1, color: palette.ink, fontWeight: '700' },
  manage: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: palette.line },
  manageButton: { flex: 1, minHeight: 46, justifyContent: 'center', alignItems: 'center', padding: 8 },
  action: { color: palette.accentDark, fontWeight: '700', textAlign: 'center' },
  galleryOption: { backgroundColor: palette.accentSoft, borderColor: palette.accentMid },
  galleryIcon: { width: 48, height: 48, borderRadius: radius.lg, backgroundColor: palette.accentDark, justifyContent: 'center', alignItems: 'center' },
  copy: { flex: 1, gap: 4 },
  hint: { color: palette.inkSecondary },
  count: { color: palette.accentDark, fontWeight: '700', backgroundColor: palette.surface, borderRadius: radius.md, paddingHorizontal: 8, paddingVertical: 5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  tile: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: palette.well, borderWidth: 1, borderColor: palette.line },
  tileRejected: { borderColor: palette.danger, borderWidth: 2 },
  rejectBadge: { position: 'absolute', top: 4, left: 4, width: 18, height: 18, borderRadius: radius.full, backgroundColor: palette.danger, alignItems: 'center', justifyContent: 'center' },
  rejectCopy: { position: 'absolute', left: 4, right: 4, bottom: 42 },
  rejectText: { color: palette.white, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 4 },
  replaceAction: { position: 'absolute', top: 4, right: 4, width: 36, height: 36, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.overlay },
  tileActions: { position: 'absolute', right: 4, bottom: 4, flexDirection: 'row', gap: 4 },
  tileAction: { width: 32, height: 32, borderRadius: radius.full, backgroundColor: 'rgba(17,47,45,0.72)', alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { flex: 1, color: palette.ink, fontWeight: '700' },
});
