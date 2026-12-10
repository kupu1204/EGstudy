import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy, rectSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, RotateCcw, X } from 'lucide-react';
import type { OrderQuestion } from '../../types';
import { cx } from '../ui';

const LABELS = '(A)(B)(C)(D)(E)(F)(G)(H)'.match(/\(.\)/g)!;

/**
 * 순서 배열 입력.
 * - 아래 보기에서 탭하면 답안 칸에 차례로 추가 (탭 방식)
 * - 답안 칸의 항목은 길게 눌러 끌어서 순서를 바꿀 수 있음 (드래그 방식)
 * - 답안 칸의 항목을 탭하면 다시 보기로 돌아감
 */
export default function OrderInput({
  q,
  sequence,
  onChange,
  disabled,
  parts,
}: {
  q: OrderQuestion;
  sequence: string[];
  onChange: (seq: string[]) => void;
  disabled?: boolean;
  parts?: boolean[];
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const byId = new Map(q.items.map((it) => [it.id, it]));
  const bank = q.items.filter((it) => !sequence.includes(it.id));
  const big = q.unit === 'sentence' || q.unit === 'paragraph' || q.unit === 'flow';
  const labelOf = (id: string) => (big ? LABELS[q.items.findIndex((x) => x.id === id)] : '');

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = sequence.indexOf(String(e.active.id));
    const to = sequence.indexOf(String(e.over.id));
    if (from >= 0 && to >= 0) onChange(arrayMove(sequence, from, to));
  };

  return (
    <div className="space-y-3">
      {big && (
        <div className="space-y-2">
          {q.items.map((it) => (
            <div key={it.id} className="flex gap-2 rounded-xl bg-gray-50 p-3 text-[15px] leading-relaxed dark:bg-white/5">
              <span className="shrink-0 font-bold text-brand">{labelOf(it.id)}</span>
              <span className={cx(q.unit === 'flow' ? '' : 'en')}>{it.text}</span>
            </div>
          ))}
        </div>
      )}

      <div
        className={cx(
          'min-h-[64px] rounded-2xl border-2 border-dashed p-2 transition',
          sequence.length ? 'border-brand-400/60 bg-brand-50 dark:bg-brand/10' : 'border-gray-200 dark:border-night-line',
        )}
      >
        {!sequence.length && <p className="py-4 text-center text-sm text-gray-400">아래 {big ? '기호' : '보기'}를 순서대로 탭하세요</p>}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={sequence} strategy={big ? verticalListSortingStrategy : rectSortingStrategy}>
            <div className={cx(big ? 'flex flex-col gap-2' : 'flex flex-wrap gap-2')}>
              {sequence.map((id, i) => (
                <SortItem
                  key={id}
                  id={id}
                  text={big ? labelOf(id) + (q.unit === 'flow' ? ' ' + byId.get(id)!.text : '') : byId.get(id)!.text}
                  index={i}
                  big={big}
                  disabled={disabled}
                  state={parts ? (parts[i] ? 'ok' : 'bad') : undefined}
                  onRemove={() => onChange(sequence.filter((x) => x !== id))}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      </div>

      {!disabled && (
        <div className="flex flex-wrap items-center gap-2">
          {bank.map((it) => (
            <button
              key={it.id}
              onClick={() => onChange([...sequence, it.id])}
              className={cx('chip en min-h-[44px] max-w-full whitespace-normal py-1.5 text-left text-[15px]', big && 'px-4 font-bold text-brand')}
            >
              {big ? labelOf(it.id) : it.text}
            </button>
          ))}
          {sequence.length > 0 && (
            <button className="btn-ghost ml-auto min-h-[36px] px-2 text-sm" onClick={() => onChange([])}>
              <RotateCcw size={15} /> 초기화
            </button>
          )}
        </div>
      )}
      {!disabled && sequence.length > 1 && <p className="text-xs text-gray-400">답안 칸의 항목을 길게 눌러 끌면 순서를 바꿀 수 있어요. 탭하면 빠집니다.</p>}
    </div>
  );
}

function SortItem({
  id,
  text,
  index,
  big,
  disabled,
  state,
  onRemove,
}: {
  id: string;
  text: string;
  index: number;
  big: boolean;
  disabled?: boolean;
  state?: 'ok' | 'bad';
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={() => !disabled && onRemove()}
      className={cx(
        'flex touch-manipulation select-none items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[15px] shadow-sm ring-1 ring-brand-400/40 dark:bg-night-card',
        big && 'w-full',
        isDragging && 'z-10 opacity-80 shadow-lg',
        state === 'ok' && 'ring-2 ring-ok',
        state === 'bad' && 'ring-2 ring-bad',
        !disabled && 'cursor-grab',
      )}
    >
      {big && <span className="text-xs font-bold text-gray-400">{index + 1}</span>}
      {big && !disabled && <GripVertical size={16} className="text-gray-300" />}
      <span className="en flex-1">{text}</span>
      {!disabled && !big && <X size={14} className="text-gray-300" />}
    </div>
  );
}
