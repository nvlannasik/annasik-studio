import {
  ArrowUpCircle,
  Box,
  FilePlus2,
  FolderOpen,
  IdCard,
  Moon,
  Redo2,
  Save,
  Shapes,
  Shirt,
  SquareDashed,
  Sun,
  Undo2,
  Unplug,
  Usb,
} from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { IconButton, shortcut } from './IconButton';
import { t } from './i18n';

export type View = 'material' | 'machine' | 'mockup' | 'card';
const VIEWS = [
  ['material', 'Bahan', SquareDashed],
  ['machine', 'Mesin 3D', Box],
  ['mockup', 'Kaos', Shirt],
  // Another piece of work, beside the design that the others show.
  ['card', 'Kartu', IdCard],
] as const;
const SIDES = [
  ['Depan', false],
  ['Belakang', true],
] as const;

interface TopBarProps {
  view: View;
  onView: (view: View) => void;
  isEmpty: boolean;
  busy: boolean;
  connected: boolean;
  isSimulator: boolean;
  isDark: boolean;
  onNew: () => void;
  onNewCard: () => void;
  /** null for a design, and for a sheet of stickers, because the machine cuts those. */
  cardSide: { hasBack: boolean; isBack: boolean; onSide: (isBack: boolean) => void } | null;
  onOpen: () => void;
  onSave: () => void;
  /** Absent when there is nothing to undo or redo. */
  onUndo: (() => void) | undefined;
  onRedo: (() => void) | undefined;
  onTheme: () => void;
  onConnect: () => void;
  /** Absent when this is the newest version. */
  onUpdate: (() => void) | undefined;
}

const nothing = () => {};

export function TopBar(p: TopBarProps) {
  return (
    <header>
      <div className="start">
        <h1>
          <img src="/icon.svg" alt="" width="28" height="28" />
          Annasik Studio
        </h1>
        <div className="tools">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button type="button" className="quiet" disabled={p.busy}>
                <FilePlus2 size={17} aria-hidden="true" />
                {t('Baru')}
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="menu" sideOffset={6} align="start">
                <DropdownMenu.Item onSelect={p.onNew}>
                  <Shapes size={18} aria-hidden="true" />
                  {t('Desain untuk dipotong')}
                </DropdownMenu.Item>
                <DropdownMenu.Item onSelect={p.onNewCard}>
                  <IdCard size={18} aria-hidden="true" />
                  {t('Kartu untuk dicetak')}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          <button type="button" className="quiet" disabled={p.busy} onClick={p.onOpen}>
            <FolderOpen size={17} aria-hidden="true" />
            {t('Buka')}
          </button>
          <button type="button" className="quiet" disabled={p.isEmpty} onClick={p.onSave}>
            <Save size={17} aria-hidden="true" />
            {t('Simpan')}
          </button>
          <span className="divider" />
          <IconButton
            icon={Undo2}
            label={t('Urungkan')}
            shortcut={shortcut('Z')}
            disabled={!p.onUndo}
            onClick={p.onUndo ?? nothing}
          />
          <IconButton
            icon={Redo2}
            label={t('Ulangi')}
            shortcut={shortcut('Y')}
            disabled={!p.onRedo}
            onClick={p.onRedo ?? nothing}
          />
        </div>
      </div>
      <div className="middle">
        <fieldset className="segments views">
          <legend className="hidden">{t('Tampilan')}</legend>
          {VIEWS.map(([id, name, Icon]) => (
            <label key={id} title={t(name)}>
              <input
                type="radio"
                name="view"
                checked={p.view === id}
                // While the machine works, the design that it cuts stays on the screen.
                disabled={id === 'card' && p.busy}
                onChange={() => p.onView(id)}
              />
              <span>
                <Icon size={16} aria-hidden="true" />
                {t(name)}
              </span>
            </label>
          ))}
        </fieldset>
        {p.cardSide?.hasBack && (
          <fieldset className="segments views two">
            <legend className="hidden">{t('Sisi kartu')}</legend>
            {SIDES.map(([name, isBack]) => (
              <label key={name}>
                <input
                  type="radio"
                  name="side"
                  checked={p.cardSide!.isBack === isBack}
                  onChange={() => p.cardSide!.onSide(isBack)}
                />
                <span>{t(name)}</span>
              </label>
            ))}
          </fieldset>
        )}
      </div>
      <div className="tools end">
        {p.onUpdate && <IconButton icon={ArrowUpCircle} label={t('Versi baru siap')} onClick={p.onUpdate} />}
        <IconButton
          icon={p.isDark ? Sun : Moon}
          label={p.isDark ? t('Tema terang') : t('Tema gelap')}
          onClick={p.onTheme}
        />
        {/* A card is not cut. A machine that is still connected can be let go. */}
        {(!p.cardSide || p.connected) && (
          <>
            <span className="connection" data-on={p.connected}>
              {!p.connected ? t('Belum terhubung') : p.isSimulator ? t('Simulasi') : t('Mesin terhubung')}
            </span>
            <button
              type="button"
              className={p.connected ? '' : 'strong'}
              disabled={p.busy}
              onClick={p.onConnect}
            >
              {p.connected ? <Unplug size={17} aria-hidden="true" /> : <Usb size={17} aria-hidden="true" />}
              {p.connected ? t('Putuskan') : t('Hubungkan mesin')}
            </button>
          </>
        )}
      </div>
    </header>
  );
}
