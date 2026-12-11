import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import '../styles/dashboard.css';

const WEEKDAYS = {
  en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
  fr: ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'],
};
const WORDS = {
  en: { pickDate: 'Select date', pickMonth: 'Select month', today: 'Today', thisMonth: 'This month', clear: 'Clear', prevYear: 'Previous year', nextYear: 'Next year' },
  fr: { pickDate: 'Choisir une date', pickMonth: 'Choisir un mois', today: 'Aujourd’hui', thisMonth: 'Ce mois-ci', clear: 'Effacer', prevYear: 'Année précédente', nextYear: 'Année suivante' },
};

const pad = (n) => String(n).padStart(2, '0');
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function parseValue(value) {
  const [y, m, d] = String(value || '').split('-').map(Number);
  if (!y || !m) return null;
  return { year: y, month: m - 1, day: d || 1 };
}

function monthNames(locale, month) {
  const fmt = new Intl.DateTimeFormat(locale, { month });
  return Array.from({ length: 12 }, (_, i) => capital(fmt.format(new Date(2000, i, 1)).replace(/\.$/, '')));
}

// A calendar date picker: a month dropdown next to the year (with its own
// up/down steppers), then a day grid. The selected day gets the gold
// circle. Used for every date field in the app so they all look the same.
//
// value / onChange use the same "YYYY-MM-DD" text as <input type="date">
// ("YYYY-MM" with mode="month"). min / max (same format) grey out the days
// outside the range. Optional fields get a small "Clear" link.
export default function DatePicker({
  id,
  value,
  onChange,
  placeholder,
  min,
  max,
  disabled = false,
  required = false,
  clearable,
  mode = 'day',
  className = '',
  style,
  ariaLabel,
}) {
  const { i18n } = useTranslation();
  const lang = String(i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr' : 'en';
  const locale = lang === 'fr' ? 'fr-CA' : 'en-CA';
  const words = WORDS[lang];
  const months = monthNames(locale, 'long');
  const shortMonths = monthNames(locale, 'short');
  const isMonth = mode === 'month';
  const canClear = clearable !== undefined ? clearable : !required;

  const today = new Date();
  const parsed = parseValue(value);
  const [open, setOpen] = useState(false);
  const [monthMenuOpen, setMonthMenuOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [viewYear, setViewYear] = useState(parsed ? parsed.year : today.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed ? parsed.month : today.getMonth());
  const ref = useRef(null);
  const monthSelectRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const p = parseValue(value);
      setViewYear(p ? p.year : today.getFullYear());
      setViewMonth(p ? p.month : today.getMonth());
    } else {
      setMonthMenuOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Open the calendar to the left when there isn't room on the right
  // (a date field at the right edge of a form, or on a phone).
  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setAlignRight(rect.left + 280 > window.innerWidth - 8 && rect.right - 280 >= 8);
  }, [open]);

  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);

  const display = () => {
    if (!parsed) return '';
    const date = new Date(parsed.year, parsed.month, parsed.day);
    if (isMonth) return capital(date.toLocaleDateString(locale, { month: 'long', year: 'numeric' }));
    return date.toLocaleDateString(lang === 'fr' ? 'fr-CA' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const keyOf = (y, m, d) => (isMonth ? `${y}-${pad(m + 1)}` : `${y}-${pad(m + 1)}-${pad(d)}`);
  const lo = min ? String(min).slice(0, isMonth ? 7 : 10) : null;
  const hi = max ? String(max).slice(0, isMonth ? 7 : 10) : null;
  const outOfRange = (key) => (lo && key < lo) || (hi && key > hi);

  const pick = (key) => {
    if (outOfRange(key)) return;
    onChange(key);
    setOpen(false);
  };

  const todayKey = keyOf(today.getFullYear(), today.getMonth(), today.getDate());
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const isSelected = (day) => parsed && parsed.year === viewYear && parsed.month === viewMonth && (isMonth || parsed.day === day);
  const isToday = (day) => today.getFullYear() === viewYear && today.getMonth() === viewMonth && (isMonth || today.getDate() === day);

  return (
    <div className={`pd-datepicker${className ? ` ${className}` : ''}`} ref={ref} style={style}>
      <button
        type="button"
        id={id}
        className="pd-input pd-datepicker-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        {value ? display() : <span className="pd-datepicker-placeholder">{placeholder || (isMonth ? words.pickMonth : words.pickDate)}</span>}
      </button>
      {required && (
        // Keeps the browser's "please fill in this field" check on forms.
        <input className="pd-datepicker-required" tabIndex={-1} aria-hidden="true" required value={value || ''} onChange={() => {}} />
      )}

      {open && (
        <div
          className={`pd-datepicker-popover${alignRight ? ' align-right' : ''}`}
          role="dialog"
          aria-label={ariaLabel || placeholder || (isMonth ? words.pickMonth : words.pickDate)}
          onClick={(e) => {
            // A click anywhere else in the calendar closes the month menu.
            if (monthMenuOpen && monthSelectRef.current && !monthSelectRef.current.contains(e.target)) {
              setMonthMenuOpen(false);
            }
          }}
        >
          <div className="pd-datepicker-year-nav">
            {!isMonth && (
              <div className="pd-datepicker-month-select" ref={monthSelectRef}>
                <button
                  type="button"
                  className="pd-datepicker-month-trigger"
                  aria-haspopup="listbox"
                  aria-expanded={monthMenuOpen}
                  onClick={() => setMonthMenuOpen((v) => !v)}
                >
                  {months[viewMonth]}
                  <span className="pd-datepicker-chevron" aria-hidden="true">&#9662;</span>
                </button>
                {monthMenuOpen && (
                  <div className="pd-datepicker-month-menu" role="listbox">
                    {months.map((m, i) => (
                      <button
                        type="button"
                        key={m}
                        role="option"
                        aria-selected={i === viewMonth}
                        className={`pd-datepicker-month-menu-item${i === viewMonth ? ' active' : ''}`}
                        onClick={() => {
                          setViewMonth(i);
                          setMonthMenuOpen(false);
                        }}
                      >
                        {shortMonths[i]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="pd-datepicker-year-stepper">
              <button type="button" className="pd-datepicker-year-btn" onClick={() => setViewYear((y) => y - 1)} aria-label={words.prevYear}>&#9660;</button>
              <span className="pd-datepicker-year">{viewYear}</span>
              <button type="button" className="pd-datepicker-year-btn" onClick={() => setViewYear((y) => y + 1)} aria-label={words.nextYear}>&#9650;</button>
            </div>
          </div>

          {isMonth ? (
            <div className="pd-datepicker-months">
              {months.map((m, i) => {
                const key = keyOf(viewYear, i, 1);
                const sel = parsed && parsed.year === viewYear && parsed.month === i;
                const now = today.getFullYear() === viewYear && today.getMonth() === i;
                return (
                  <button
                    type="button"
                    key={m}
                    disabled={outOfRange(key)}
                    className={`pd-datepicker-month-cell${sel ? ' selected' : ''}${now && !sel ? ' today' : ''}`}
                    onClick={() => pick(key)}
                  >
                    {shortMonths[i]}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="pd-datepicker-calendar">
              <div className="pd-datepicker-weekdays">
                {WEEKDAYS[lang].map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>
              <div className="pd-datepicker-days">
                {cells.map((day, idx) => {
                  if (day === null) return <span key={`empty-${idx}`} className="pd-datepicker-day empty" />;
                  const key = keyOf(viewYear, viewMonth, day);
                  const sel = isSelected(day);
                  return (
                    <button
                      type="button"
                      key={day}
                      disabled={outOfRange(key)}
                      aria-pressed={sel}
                      className={`pd-datepicker-day${sel ? ' selected' : ''}${isToday(day) && !sel ? ' today' : ''}`}
                      onClick={() => pick(key)}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pd-datepicker-foot">
            <button type="button" className="pd-datepicker-link" disabled={outOfRange(todayKey)} onClick={() => pick(todayKey)}>
              {isMonth ? words.thisMonth : words.today}
            </button>
            {canClear && value && (
              <button type="button" className="pd-datepicker-link" onClick={() => { onChange(''); setOpen(false); }}>
                {words.clear}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
