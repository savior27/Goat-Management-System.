import type { ReactNode } from 'react';
import { EmptyState } from './EmptyState';
import { Inbox } from 'lucide-react';

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  render: (row: T) => ReactNode;
  hideOnMobileCard?: boolean;
}

interface DataTableProps<T> {
  data: T[];
  columns: TableColumn<T>[];
  keyExtractor: (row: T) => string;
  emptyTitle?: string;
  emptyDescription?: string;
  mobileTitle?: (row: T) => ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  emptyTitle = 'No records found',
  emptyDescription,
  mobileTitle,
}: DataTableProps<T>) {
  if (data.length === 0) {
    return (
      <EmptyState
        icon={<Inbox className="h-6 w-6" />}
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  return (
    <div>
      {/* Desktop & Tablet structured table */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E2E6DC]">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E2E6DC] bg-[#F6F7F4] text-xs font-semibold uppercase tracking-wider text-[#54625A]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3 ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEFE8] bg-white">
            {data.map((row) => (
              <tr
                key={keyExtractor(row)}
                className="transition-colors hover:bg-[#FAFBF8]"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3.5 text-[#17211B] ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                    }`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile / Android responsive stacked card view */}
      <div className="space-y-3 md:hidden">
        {data.map((row) => (
          <div
            key={keyExtractor(row)}
            className="rounded-xl border border-[#E2E6DC] bg-white p-4 shadow-[0_1px_2px_rgba(19,42,31,0.03)]"
          >
            {mobileTitle && (
              <div className="mb-3 border-b border-[#ECEFE8] pb-2.5">
                {mobileTitle(row)}
              </div>
            )}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              {columns
                .filter((col) => !col.hideOnMobileCard)
                .map((col) => (
                  <div key={col.key} className="space-y-0.5">
                    <dt className="font-medium text-[#64746A]">{col.header}</dt>
                    <dd className="font-medium text-[#17211B]">
                      {col.render(row)}
                    </dd>
                  </div>
                ))}
            </dl>
          </div>
        ))}
      </div>
    </div>
  );
}
