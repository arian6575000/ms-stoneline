import React, { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { useData } from '../../lib/hooks';
import { Repo } from '../../db/repo';
import { SITE_STATUSES, SiteStatus } from '../../db/types';
import { fileUri, openFile, pickPhotos, deleteFiles } from '../../lib/files';
import { Fmt } from '../../lib/format';
import { space, radius } from '../../lib/theme';
import { Badge, Button, Card, EmptyState, Field, Header, Hero, IconButton, Pressy, Progress, Screen, SectionHeader, Skeleton, T } from '../../ui/kit';
import { ActionMenu, OptionSheet, Sheet } from '../../ui/Sheet';
import { BillCard } from '../../ui/parts';
import { SITE_STATUS_META } from '../../ui/meta';
import { useCan } from '../../license/LicenseGate';
import { LockedScreen } from '../../ui/Locked';

export default function SiteDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sid = Number(id);
  const router = useRouter(); const { c } = useTheme(); const can = useCan();
  const { toast, bump, confirm } = useApp();
  const [menu, setMenu] = useState(false); const [statusOpen, setStatusOpen] = useState(false); const [taskOpen, setTaskOpen] = useState(false); const [task, setTask] = useState('');
  const [photoKind, setPhotoKind] = useState<null | 'before' | 'after'>(null);
  const { data, loading } = useData(async () => {
    const site = await Repo.getSite(sid); if (!site) return null;
    const [customer, tasks, costing, bills, photos] = await Promise.all([site.customerId ? Repo.getCustomer(site.customerId) : null, Repo.listTasks(sid), Repo.siteCosting(sid), Repo.listBills({ siteId: sid }), Repo.listAttachments({ siteId: sid })]);
    return { site, customer, tasks, costing, bills, photos };
  }, [sid]);
  if (!can('sites.tracker')) return <LockedScreen title="Site" feature="The site job tracker" />;
  if (!loading && !data) return <View style={{ flex: 1, backgroundColor: c.bg }}><Header title="Site" back /><EmptyState icon="home" title="Site not found" message="It may have been deleted." /></View>;
  const s = data?.site; const m = s ? SITE_STATUS_META[s.status] : null;
  const done = data?.tasks.filter((t) => t.done).length ?? 0; const total = data?.tasks.length ?? 0;
  const k = data?.costing;

  const addPhotos = async (source: 'camera' | 'gallery') => {
    const kind = photoKind!; setPhotoKind(null);
    try {
      for (const f of await pickPhotos(source)) await Repo.addAttachment({ siteId: sid, kind, name: f.name, file: f.file, mime: f.mime, size: f.size });
      bump(); toast('Photo added', 'success');
    } catch (e: any) { toast(String(e?.message || 'Could not add photo'), 'error'); }
  };
  const removePhoto = async (pid: number) => { if (await confirm('Delete this photo?', { danger: true, okLabel: 'Delete' })) { deleteFiles([await Repo.deleteAttachment(pid)]); bump(); } };
  const remove = async () => { if (s && (await confirm(`Delete ${s.name}? Photos and stages are removed; bills stay on record.`, { danger: true, okLabel: 'Delete' }))) { deleteFiles(await Repo.deleteSite(sid)); bump(); toast('Site deleted'); router.back(); } };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={s?.name ?? ' '} large={false} back right={<IconButton icon="ellipsis-horizontal" tone="soft" label="More actions" onPress={() => setMenu(true)} />} />
      <Screen>
        {loading || !data || !s || !m || !k ? <Skeleton h={180} r={28} /> : (
          <>
            <Hero>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T v="overline" color="rgba(255,255,255,0.8)">{[s.workType, s.areaSqft ? `${Fmt.qty(s.areaSqft)} sq ft` : ''].filter(Boolean).join(' · ')}</T>
                <Pressy onPress={() => setStatusOpen(true)} haptics="tap"><Badge label={m.label} tone={m.tone} icon={m.icon} /></Pressy>
              </View>
              <T v="title" color="#fff" style={{ marginTop: 6 }}>{s.name}</T>
              <T v="label" color="rgba(255,255,255,0.85)">{[data.customer?.name, s.address].filter(Boolean).join(' · ') || 'No customer linked'}</T>
              <View style={{ marginTop: space.lg, gap: 6 }}><Progress value={total ? (done / total) * 100 : 0} tone="success" /><T v="caption" color="rgba(255,255,255,0.85)">{done} of {total} stages done{s.endDate ? ` · finish ${Fmt.date(s.endDate, true)}` : ''}</T></View>
            </Hero>

            <SectionHeader title="Job profit" />
            <Card pad="md" style={{ gap: space.sm }}>
              <Line k="Billed (without tax)" v={Fmt.money(k.billed - k.tax)} />
              <Line k="Material cost" v={`− ${Fmt.money(k.materialCost)}`} muted />
              <Line k="Labour (attendance)" v={`− ${Fmt.money(k.labourCost)}`} muted />
              <Line k="Site expenses" v={`− ${Fmt.money(k.expenses)}`} muted />
              <View style={{ height: 1, backgroundColor: c.border }} />
              <Line k="Profit" v={Fmt.money(k.profit)} strong color={k.profit >= 0 ? c.success : c.danger} />
              <T v="caption" color={c.textFaint}>Received {Fmt.money(k.received)} of {Fmt.money(k.billed)} billed{k.budget ? ` · contract ${Fmt.money(k.budget)}` : ''}</T>
              {k.budget > 0 ? <Progress value={(k.billed / k.budget) * 100} tone={k.billed > k.budget ? 'warning' : 'primary'} /> : null}
            </Card>

            <SectionHeader title="Stages" action="Add stage" onAction={() => setTaskOpen(true)} />
            <Card pad="md" style={{ gap: space.xs }}>
              {data.tasks.length === 0 ? <T v="body" color={c.textMuted}>No stages. Add your own.</T> : data.tasks.map((t) => (
                <Pressy key={t.id} haptics="medium" scale={0.99} accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={t.title}
                  onPress={async () => { await Repo.toggleTask(t.id); bump(); }} onLongPress={async () => { if (await confirm(`Remove stage “${t.title}”?`, { danger: true, okLabel: 'Remove' })) { await Repo.deleteTask(t.id); bump(); } }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: t.done ? c.success : c.borderStrong, backgroundColor: t.done ? c.success : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{t.done ? <Ionicons name="checkmark" size={17} color="#fff" /> : null}</View>
                  <T v="bodyStrong" style={{ flex: 1, textDecorationLine: t.done ? 'line-through' : 'none' }} color={t.done ? c.textMuted : c.text}>{t.title}</T>
                  {t.doneAt ? <T v="caption" color={c.textFaint}>{Fmt.date(t.doneAt, true)}</T> : null}
                </Pressy>
              ))}
            </Card>

            <SectionHeader title="Photos" />
            {(['before', 'after'] as const).map((kind) => {
              const list = data.photos.filter((p) => p.kind === kind);
              return (
                <View key={kind} style={{ marginBottom: space.md }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><T v="label" color={c.textMuted}>{kind === 'before' ? 'Before' : 'After'}</T><Button size="sm" variant="ghost" icon="camera" label="Add" onPress={() => setPhotoKind(kind)} /></View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                    {list.length === 0 ? <T v="caption" color={c.textFaint}>No {kind} photos.</T> : list.map((p) => (
                      <Pressy key={p.id} haptics="tap" scale={0.97} onPress={() => openFile(p.file, p.mime).catch(() => {})} onLongPress={() => removePhoto(p.id)} accessibilityLabel={`${kind} photo`}>
                        <Image source={{ uri: fileUri(p.file) }} style={{ width: 120, height: 120, borderRadius: radius.md, backgroundColor: c.surfaceAlt }} />
                      </Pressy>
                    ))}
                  </ScrollView>
                </View>
              );
            })}
            <T v="caption" color={c.textFaint}>Tap a photo to open or share, long-press to delete.</T>

            <SectionHeader title="Bills" action="New bill" onAction={() => router.push({ pathname: '/doc/edit', params: { kind: 'bill', siteId: String(sid), ...(s.customerId ? { customerId: String(s.customerId) } : {}) } })} />
            <View style={{ gap: space.sm }}>{data.bills.length === 0 ? <T v="body" color={c.textMuted}>No bills for this site yet.</T> : data.bills.map((b) => <BillCard key={b.id} bill={b} onPress={() => router.push({ pathname: '/bill/[id]', params: { id: String(b.id) } })} />)}</View>
            {s.notes ? <><SectionHeader title="Notes" /><Card pad="md"><T v="body">{s.notes}</T></Card></> : null}
          </>
        )}
      </Screen>
      <OptionSheet<SiteStatus> visible={statusOpen} onClose={() => setStatusOpen(false)} title="Site status" value={s?.status} options={SITE_STATUSES.map((x) => ({ key: x, label: SITE_STATUS_META[x].label, icon: SITE_STATUS_META[x].icon }))} onPick={async (x) => { await Repo.setSiteStatus(sid, x); bump(); }} />
      <ActionMenu visible={menu} onClose={() => setMenu(false)} title={s?.name} actions={[
        { label: 'Edit site', icon: 'create' as const, onPress: () => router.push({ pathname: '/site/edit', params: { id: String(sid) } }) },
        { label: 'Add expense', icon: 'wallet' as const, onPress: () => router.push({ pathname: '/expenses', params: { siteId: String(sid) } }) },
        { label: 'Delete site', icon: 'trash' as const, danger: true, onPress: remove },
      ]} />
      <ActionMenu visible={photoKind != null} onClose={() => setPhotoKind(null)} title={`Add ${photoKind ?? ''} photo`} actions={[{ label: 'Take photo', icon: 'camera' as const, onPress: () => addPhotos('camera') }, { label: 'Choose from gallery', icon: 'images' as const, onPress: () => addPhotos('gallery') }]} />
      <Sheet visible={taskOpen} onClose={() => setTaskOpen(false)} title="Add stage" footer={<Button block icon="checkmark" label="Add" onPress={async () => { if (task.trim()) { await Repo.addTask(sid, task); setTask(''); setTaskOpen(false); bump(); } }} />}>
        <Field label="Stage name" value={task} onChangeText={setTask} placeholder="e.g. Grouting, Skirting, Final cleaning" autoFocus />
      </Sheet>
    </View>
  );
}
function Line({ k, v, strong, muted, color }: { k: string; v: string; strong?: boolean; muted?: boolean; color?: string }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v={strong ? 'bodyStrong' : 'body'} color={muted ? c.textMuted : undefined}>{k}</T><T v={strong ? 'heading' : 'body'} color={color ?? (muted ? c.textMuted : undefined)}>{v}</T></View>;
}
