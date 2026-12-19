import { Link } from 'react-router-dom';
import { Baby, HeartHandshake, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n';
import type {
  GoatParentRef,
  GoatProfileResponse,
  GoatStatusValue,
} from '../../types/goats';
import { GoatAvatar } from './GoatAvatar';
import { GoatStatusBadge } from './GoatStatusBadge';

interface FamilyTreeDiagramProps {
  profile: GoatProfileResponse;
}

interface TreeKidNode {
  key: string;
  linkGoatId: string | null;
  tagNumber: string;
  name: string | null;
  sex: string;
  dateOfBirth: string | null;
  status: string;
  birthWeightKg: number | null;
  primaryPhotoUrl: string | null;
  isStillbornOrLoss: boolean;
}

function RelativeTreeNode({
  roleLabel,
  goat,
  emptyLabel,
  compact = false,
}: {
  roleLabel: string;
  goat: GoatParentRef | null;
  emptyLabel: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border border-[#DCE2D7] bg-white ${
        compact ? 'p-2.5' : 'p-3'
      } shadow-xs`}
    >
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#64746A]">
        {roleLabel}
      </p>
      {goat ? (
        <Link
          to={`/goats/${goat.id}`}
          className="flex items-center gap-2.5 rounded-lg p-1 transition-colors hover:bg-[#EEF7F0]"
        >
          <GoatAvatar
            photoUrl={goat.primaryPhotoUrl}
            name={goat.name}
            tagNumber={goat.tagNumber}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded border border-[#C5E3CB] bg-[#EEF7F0] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#132A1F]">
              {goat.tagNumber}
            </span>
            <p className="mt-0.5 truncate text-xs font-semibold text-[#132A1F]">
              {goat.name || goat.tagNumber}
            </p>
          </div>
          {!compact && <GoatStatusBadge status={goat.status} />}
        </Link>
      ) : (
        <p className="py-1.5 text-center text-[11px] text-[#7D8C83]">
          {emptyLabel}
        </p>
      )}
    </div>
  );
}

export function FamilyTreeDiagram({ profile }: FamilyTreeDiagramProps) {
  const { t } = useI18n();
  const { goat, family } = profile;

  const hasAnyGrandparent = Boolean(
    family.grandparents.maternalGrandmother ||
      family.grandparents.maternalGrandfather ||
      family.grandparents.paternalGrandmother ||
      family.grandparents.paternalGrandfather
  );

  // Merge birthKids (preserves stillborns & birth weights) with pedigree offspring
  const mergedKidsMap = new Map<string, TreeKidNode>();

  for (const bk of family.birthKids) {
    const key = bk.kidGoatId ?? `birth-${bk.id}`;
    const isLoss =
      bk.birthStatus === 'STILLBORN' || bk.birthStatus === 'DIED_NEONATAL';
    mergedKidsMap.set(key, {
      key,
      linkGoatId: bk.kidGoatId,
      tagNumber: bk.kidTagNumber,
      name: bk.name,
      sex: bk.sex,
      dateOfBirth: bk.birthDate,
      status: bk.currentStatus ?? bk.birthStatus,
      birthWeightKg: bk.birthWeightKg,
      primaryPhotoUrl: bk.primaryPhotoUrl,
      isStillbornOrLoss: isLoss && !bk.currentStatus,
    });
  }

  for (const child of family.offspring) {
    if (!mergedKidsMap.has(child.id)) {
      mergedKidsMap.set(child.id, {
        key: child.id,
        linkGoatId: child.id,
        tagNumber: child.tagNumber,
        name: child.name,
        sex: child.sex,
        dateOfBirth: child.dateOfBirth,
        status: child.status,
        birthWeightKg: null,
        primaryPhotoUrl: child.primaryPhotoUrl,
        isStillbornOrLoss: false,
      });
    }
  }

  const kidNodes = Array.from(mergedKidsMap.values());

  return (
    <div className="space-y-4">
      {/* Generation 1: Grandparents (shown when recorded) */}
      {hasAnyGrandparent && (
        <div className="space-y-2">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-dashed border-[#D4DBD0] bg-[#FAFBF9] p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#54625A]">
                {t.goats.profile.family.maternalGrandparents}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <RelativeTreeNode
                  roleLabel={t.goats.profile.family.motherTitle}
                  goat={family.grandparents.maternalGrandmother}
                  emptyLabel={t.goats.profile.family.unknownParent}
                  compact
                />
                <RelativeTreeNode
                  roleLabel={t.goats.profile.family.fatherTitle}
                  goat={family.grandparents.maternalGrandfather}
                  emptyLabel={t.goats.profile.family.unknownParent}
                  compact
                />
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-[#D4DBD0] bg-[#FAFBF9] p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#54625A]">
                {t.goats.profile.family.paternalGrandparents}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <RelativeTreeNode
                  roleLabel={t.goats.profile.family.motherTitle}
                  goat={family.grandparents.paternalGrandmother}
                  emptyLabel={t.goats.profile.family.unknownParent}
                  compact
                />
                <RelativeTreeNode
                  roleLabel={t.goats.profile.family.fatherTitle}
                  goat={family.grandparents.paternalGrandfather}
                  emptyLabel={t.goats.profile.family.unknownParent}
                  compact
                />
              </div>
            </div>
          </div>

          <div className="flex justify-center" aria-hidden="true">
            <div className="h-5 w-0.5 bg-[#B7C9BC]" />
          </div>
        </div>
      )}

      {/* Generation 2: Biological Parents */}
      <div className="mx-auto max-w-3xl">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <RelativeTreeNode
            roleLabel={t.goats.profile.family.motherTitle}
            goat={family.mother}
            emptyLabel={t.goats.profile.family.unknownParent}
          />
          <RelativeTreeNode
            roleLabel={t.goats.profile.family.fatherTitle}
            goat={family.father}
            emptyLabel={t.goats.profile.family.unknownParent}
          />
        </div>

        {/* Visual Parent Connector Branches */}
        <div className="hidden sm:flex flex-col items-center" aria-hidden="true">
          <div className="grid w-1/2 grid-cols-2">
            <div className="h-4 border-l-2 border-[#94B49F] mx-auto" />
            <div className="h-4 border-l-2 border-[#94B49F] mx-auto" />
          </div>
          <div className="h-0.5 w-1/2 bg-[#94B49F]" />
          <div className="h-5 w-0.5 bg-[#94B49F]" />
        </div>
        <div className="flex justify-center sm:hidden" aria-hidden="true">
          <div className="h-5 w-0.5 bg-[#94B49F]" />
        </div>
      </div>

      {/* Generation 3: Current Animal + Optional Separate Foster Mother */}
      <div className="mx-auto flex max-w-3xl flex-col items-center justify-center gap-3 md:flex-row">
        <div className="w-full max-w-sm rounded-2xl border-2 border-[#1B4332] bg-[#EEF7F0] p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#1B4332] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {t.goats.profile.family.currentGoatLabel}
            </span>
            <GoatStatusBadge status={goat.status} />
          </div>
          <div className="flex items-center gap-3">
            <GoatAvatar
              photoUrl={goat.primaryPhotoUrl}
              name={goat.name}
              tagNumber={goat.tagNumber}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <span className="inline-block rounded-md border border-[#1B4332]/30 bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
                {goat.tagNumber}
              </span>
              <p className="mt-1 truncate text-base font-bold text-[#132A1F]">
                {goat.name || goat.tagNumber}
              </p>
              <p className="truncate text-xs text-[#2D6A4F]">
                {t.goats.sexLabels[goat.sex]} • {goat.breed}
              </p>
            </div>
          </div>
        </div>

        {family.fosterMother && (
          <div className="w-full max-w-xs rounded-xl border border-dashed border-[#D97706] bg-[#FFFBEB] p-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#92400E]">
              <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.goats.profile.family.fosterBadge}</span>
            </div>
            <Link
              to={`/goats/${family.fosterMother.id}`}
              className="flex items-center gap-2.5 rounded-lg bg-white p-2 border border-[#FDE68A] hover:border-[#D97706]"
            >
              <GoatAvatar
                photoUrl={family.fosterMother.primaryPhotoUrl}
                name={family.fosterMother.name}
                tagNumber={family.fosterMother.tagNumber}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs font-bold text-[#78350F]">
                  {family.fosterMother.tagNumber}
                </p>
                <p className="truncate text-xs font-medium text-[#92400E]">
                  {family.fosterMother.name || family.fosterMother.tagNumber}
                </p>
              </div>
            </Link>
          </div>
        )}
      </div>

      {/* Generation 4: Children / Kids Branch */}
      {kidNodes.length > 0 && (
        <div className="pt-1">
          <div className="flex flex-col items-center" aria-hidden="true">
            <div className="h-5 w-0.5 bg-[#94B49F]" />
            {kidNodes.length > 1 && (
              <div className="hidden h-0.5 w-3/4 max-w-3xl bg-[#94B49F] sm:block" />
            )}
          </div>

          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {kidNodes.map((kid) => {
              const cardContent = (
                <div className="flex items-center gap-3">
                  <GoatAvatar
                    photoUrl={kid.primaryPhotoUrl}
                    name={kid.name}
                    tagNumber={kid.tagNumber}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-block rounded-md border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
                        {kid.tagNumber}
                      </span>
                      {kid.isStillbornOrLoss ? (
                        <span className="inline-flex items-center rounded-full border border-[#FECACA] bg-[#FEE2E2] px-2 py-0.5 text-[10px] font-semibold text-[#991B1B]">
                          {kid.status === 'STILLBORN'
                            ? t.goats.profile.family.stillbornBadge
                            : t.goats.profile.family.deadNeonatalBadge}
                        </span>
                      ) : (
                        <GoatStatusBadge
                          status={kid.status as GoatStatusValue}
                        />
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-[#132A1F]">
                      {kid.name || kid.tagNumber}
                    </p>
                    <p className="text-[11px] text-[#64746A]">
                      {t.goats.sexLabels[
                        kid.sex as keyof typeof t.goats.sexLabels
                      ] ?? kid.sex}{' '}
                      • {kid.dateOfBirth || '—'}
                      {kid.birthWeightKg !== null
                        ? ` • ${kid.birthWeightKg} kg`
                        : ''}
                    </p>
                  </div>
                </div>
              );

              if (kid.linkGoatId) {
                return (
                  <div key={kid.key} className="flex flex-col items-stretch">
                    <div
                      className="mx-auto hidden h-3 w-0.5 bg-[#94B49F] sm:block"
                      aria-hidden="true"
                    />
                    <Link
                      to={`/goats/${kid.linkGoatId}`}
                      className="rounded-xl border border-[#DCE2D7] bg-white p-3 transition-colors hover:border-[#2D6A4F] hover:bg-[#FAFBF9]"
                    >
                      {cardContent}
                    </Link>
                  </div>
                );
              }

              return (
                <div key={kid.key} className="flex flex-col items-stretch">
                  <div
                    className="mx-auto hidden h-3 w-0.5 bg-[#94B49F] sm:block"
                    aria-hidden="true"
                  />
                  <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2]/60 p-3">
                    {cardContent}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {kidNodes.length === 0 && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#D4DBD0] bg-[#FAFBF9] py-4 text-xs text-[#64746A]">
          <Baby className="h-4 w-4 text-[#7D8C83]" aria-hidden="true" />
          <span>{t.goats.profile.family.noOffspring}</span>
        </div>
      )}
    </div>
  );
}
