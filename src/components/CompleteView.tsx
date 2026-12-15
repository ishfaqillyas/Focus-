import { useState } from 'react';
import { Coffee, Play } from 'lucide-react';
import { motion } from 'motion/react';
import { FocusSession, Reflection } from '../types/focus';
import { formatDurationLabel } from '../utils/timerEngine';

interface CompleteViewProps {
  session: FocusSession;
  breakDurationMinutes: number;
  onSaveReflection: (sessionId: string, reflection: Reflection) => void;
  onStartAnother: () => void;
  onStartBreak: () => void;
  onFinish: () => void;
}

export function CompleteView({
  session,
  breakDurationMinutes,
  onSaveReflection,
  onStartAnother,
  onStartBreak,
  onFinish,
}: CompleteViewProps) {
  const [accomplished, setAccomplished] = useState(
    session.reflection?.accomplished ?? ''
  );
  const [distractedBy, setDistractedBy] = useState(
    session.reflection?.distractedBy ?? ''
  );

  const persistReflection = () => {
    onSaveReflection(session.id, { accomplished, distractedBy });
  };

  const handleAction = (next: () => void) => {
    persistReflection();
    next();
  };

  const isCompleted = session.status === 'completed';

  return (
    <section className="flex flex-1 flex-col px-4 py-5 sm:px-8 sm:py-12">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="glass-surface mx-auto my-auto w-full max-w-lg rounded-[28px] p-5 sm:p-9"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
          <span
            className={`font-medium ${
              isCompleted
                ? 'text-[#0D6E8D] dark:text-[#69C8E8]'
                : 'text-[#8A6400] dark:text-[#F5C542]'
            }`}
          >
            {isCompleted ? 'Session completed' : 'Session ended early'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            {formatDurationLabel(session.actualFocusedMs)} focused
          </span>
          {session.tabSwitchesDuringFocus > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {session.tabSwitchesDuringFocus} tab{' '}
                {session.tabSwitchesDuringFocus === 1 ? 'switch' : 'switches'}
              </span>
            </>
          )}
        </div>

        <h1 className="mt-2.5 break-words text-xl sm:text-2xl font-semibold tracking-tight text-[#17191F] dark:text-[#F5F6F8] [text-wrap:balance]">
          {session.focusName}
        </h1>

        <div className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="reflection-accomplished"
              className="flex items-center justify-between text-sm font-medium text-[#474D5C] dark:text-[#A6ADBB]"
            >
              <span>What did you accomplish?</span>
              <span className="text-xs font-normal text-[#636A7B] dark:text-[#7C8494]">
                Optional
              </span>
            </label>
            <textarea
              id="reflection-accomplished"
              rows={2}
              value={accomplished}
              onChange={(e) => setAccomplished(e.target.value)}
              onBlur={persistReflection}
              placeholder="A brief note on what moved forward..."
              className="mt-2 w-full resize-none rounded-2xl border border-[#17191F]/12 bg-white/90 px-3.5 py-2.5 text-base sm:text-sm text-[#17191F] placeholder:text-[#7C8494] focus:border-[#0D6E8D] focus:outline-none focus:ring-2 focus:ring-[#69C8E8]/25 dark:border-white/12 dark:bg-[#17191F]/70 dark:text-[#F5F6F8] dark:placeholder:text-[#7C8494] dark:focus:border-[#F5C542]"
            />
          </div>

          <div>
            <label
              htmlFor="reflection-distracted"
              className="flex items-center justify-between text-sm font-medium text-[#474D5C] dark:text-[#A6ADBB]"
            >
              <span>What distracted you?</span>
              <span className="text-xs font-normal text-[#636A7B] dark:text-[#7C8494]">
                Optional
              </span>
            </label>
            <input
              id="reflection-distracted"
              type="text"
              value={distractedBy}
              onChange={(e) => setDistractedBy(e.target.value)}
              onBlur={persistReflection}
              placeholder="Context switching, phone, nothing..."
              className="mt-2 w-full rounded-2xl border border-[#17191F]/12 bg-white/90 px-3.5 py-2.5 text-base sm:text-sm text-[#17191F] placeholder:text-[#7C8494] focus:border-[#0D6E8D] focus:outline-none focus:ring-2 focus:ring-[#69C8E8]/25 dark:border-white/12 dark:bg-[#17191F]/70 dark:text-[#F5F6F8] dark:placeholder:text-[#7C8494] dark:focus:border-[#F5C542]"
            />
          </div>
        </div>

        <div className="mt-7 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => handleAction(onStartAnother)}
            className="depth-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold active:scale-[0.985] transition-all whitespace-nowrap"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Start another session</span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleAction(onStartBreak)}
              className="depth-btn-secondary flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[#17191F]/12 bg-white/85 px-4 py-2.5 text-sm font-medium text-[#17191F] hover:bg-white dark:border-white/12 dark:bg-white/[0.06] dark:text-[#F5F6F8] dark:hover:bg-white/[0.1] transition-colors whitespace-nowrap"
            >
              <Coffee className="h-4 w-4 text-[#0D6E8D] dark:text-[#69C8E8]" />
              <span>Start {breakDurationMinutes}m break</span>
            </button>

            <button
              type="button"
              onClick={() => handleAction(onFinish)}
              className="depth-btn-secondary flex min-h-[46px] items-center justify-center rounded-2xl border border-[#17191F]/12 bg-white/85 px-4 py-2.5 text-sm font-medium text-[#17191F] hover:bg-white dark:border-white/12 dark:bg-white/[0.06] dark:text-[#F5F6F8] dark:hover:bg-white/[0.1] transition-colors whitespace-nowrap"
            >
              Finish
            </button>
          </div>
        </div>

        <p className="mt-4 hidden sm:block text-center text-xs text-[#636A7B] dark:text-[#7C8494]">
          Press <span className="font-mono-tabular">N</span> to start another
          session
        </p>
      </motion.div>
    </section>
  );
}
