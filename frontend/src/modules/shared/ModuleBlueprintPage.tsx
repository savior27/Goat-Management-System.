import { Link } from 'react-router-dom';
import { ArrowLeft, Database, Layers } from 'lucide-react';
import type { NavModuleItem } from '../../config/navigation';
import { useI18n } from '../../i18n';
import { ModuleIcon } from '../../components/layout/ModuleIcon';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';

interface ModuleBlueprintPageProps {
  moduleItem: NavModuleItem;
}

export function ModuleBlueprintPage({ moduleItem }: ModuleBlueprintPageProps) {
  const { t } = useI18n();
  const copy = t.modules[moduleItem.id];

  return (
    <div className="space-y-6">
      <PageHeader
        title={copy.title}
        subtitle={copy.subtitle}
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-3 py-1 text-xs font-semibold text-[#92400E]">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            {t.blueprint.badge}
          </span>
        }
        actions={
          <Link to="/">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            >
              {t.blueprint.backToDashboard}
            </Button>
          </Link>
        }
      />

      <Card>
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EEF7F0] text-[#1B4332]">
            <ModuleIcon name={moduleItem.iconName} className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <CardHeader title={t.blueprint.scopeHeading} />
            <p className="text-sm leading-relaxed text-[#425148]">
              {t.blueprint.scopeDescription}
            </p>
            <p className="text-xs font-medium text-[#2D6A4F]">
              {t.blueprint.offlineReadyNote}
            </p>
          </div>
        </div>

        <div className="mt-6 border-t border-[#ECEFE8] pt-5">
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#54625A]">
            <Database className="h-3.5 w-3.5 text-[#2D6A4F]" aria-hidden="true" />
            <span>{t.blueprint.plannedModelsLabel}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {moduleItem.plannedEntities.map((entity) => (
              <span
                key={entity}
                className="rounded-lg border border-[#D4DBD0] bg-[#FAFBF9] px-3 py-1.5 font-mono text-xs font-semibold text-[#132A1F]"
              >
                {entity}
              </span>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
