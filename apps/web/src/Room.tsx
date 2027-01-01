import { Redo2, Undo2, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { type History, redo, undo } from './history';
import { IconButton, shortcut } from './IconButton';
import { t } from './i18n';

interface RoomProps {
  title: string;
  /** What has to be done one after the other, and where one is. */
  steps?: { names: string[]; at: number };
  history: Pick<History<unknown>, 'past' | 'future'> | null | undefined;
  onStep: (update: typeof undo) => void;
  /** What would be lost is asked about first. */
  hasWork: boolean;
  onCancel: () => void;
  /** A board, the settings beside it, and a footer. */
  children: ReactNode;
}

/** Over the whole app, for work that only reaches the design when it is done. It has an undo of its own. */
export function Room({ title, steps, history, onStep, hasWork, onCancel, children }: RoomProps) {
  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Content
          className="room"
          aria-describedby={undefined}
          // Too much work to lose by one key.
          onEscapeKeyDown={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (!(e.metaKey || e.ctrlKey)) return;
            const key = e.key.toLowerCase();
            if (key !== 'z' && key !== 'y') return;
            e.preventDefault();
            onStep(key === 'z' && !e.shiftKey ? undo : redo);
          }}
        >
          <header>
            <Dialog.Title>{title}</Dialog.Title>
            {steps && (
              <ol className="steps">
                {steps.names.map((name, i) => (
                  <li key={name} aria-current={i === steps.at ? 'step' : undefined}>
                    {name}
                  </li>
                ))}
              </ol>
            )}
            <div className="tools">
              <IconButton
                icon={Undo2}
                label={t('Urungkan')}
                shortcut={shortcut('Z')}
                disabled={!history?.past.length}
                onClick={() => onStep(undo)}
              />
              <IconButton
                icon={Redo2}
                label={t('Ulangi')}
                shortcut={shortcut('Y')}
                disabled={!history?.future.length}
                onClick={() => onStep(redo)}
              />
              <button
                type="button"
                onClick={() => {
                  if (!hasWork || confirm(t('Buang hasil rapianmu? Ini tidak bisa diurungkan.'))) onCancel();
                }}
              >
                <X size={17} aria-hidden="true" />
                {t('Batalkan')}
              </button>
            </div>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
