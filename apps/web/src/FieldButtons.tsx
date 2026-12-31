import type { RefObject } from 'react';
import { t } from './i18n';
import { NUMBER_FIELD } from './table';

interface FieldButtonsProps {
  columns: string[];
  input: RefObject<HTMLTextAreaElement | null>;
  onChange: (text: string) => void;
}

/** Puts a column of the table in a text, where the cursor is or in place of what is selected. */
export function FieldButtons({ columns, input, onChange }: FieldButtonsProps) {
  const insert = (name: string) => {
    const field = input.current!;
    field.setRangeText(`{${name}}`, field.selectionStart, field.selectionEnd, 'end');
    onChange(field.value);
    field.focus();
  };
  return (
    <fieldset>
      <legend>{t('Sisipkan dari data')}</legend>
      <div className="chips">
        {[...(columns.length ? columns : [t('nama'), t('jabatan')]), NUMBER_FIELD].map((name) => (
          <button key={name} type="button" onClick={() => insert(name)}>
            {`{${name}}`}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
