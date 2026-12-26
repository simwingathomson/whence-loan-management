
"use client";

import { useEffect, useState } from "react";

export default function DashboardClientTools() {
  // Keep the displayed time updated every second.
  const [now, setNow] = useState(new Date());

  // Control whether the calendar is visible.
  const [showCalendar, setShowCalendar] = useState(false);

  // Track the month currently displayed in the calendar.
  const [month, setMonth] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Calculate the days in the displayed month.
  const firstDay = new Date(
    month.getFullYear(),
    month.getMonth(),
    1
  ).getDay();

  const daysInMonth = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0
  ).getDate();

  const today = new Date();

  return (
    <div className="top-tools">
      <div>
        <strong>
          {now.toLocaleTimeString("en-ZM")}
        </strong>
        <p>{now.toLocaleDateString("en-ZM", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })}</p>
      </div>

      <div>
        <button
          type="button"
          className="calendar-toggle"
          onClick={() => setShowCalendar(!showCalendar)}
        >
          Calendar
        </button>

        {showCalendar && (
          <div className="calendar-popover">
            <div className="calendar-head">
              <button
                type="button"
                onClick={() =>
                  setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
                }
              >
                ‹
              </button>

              <strong>
                {month.toLocaleDateString("en-ZM", {
                  month: "long",
                  year: "numeric",
                })}
              </strong>

              <button
                type="button"
                onClick={() =>
                  setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
                }
              >
                ›
              </button>
            </div>

            <div className="calendar-grid calendar-days">
              {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
                <span key={index}>{day}</span>
              ))}
            </div>

            <div className="calendar-grid">
              {Array.from({ length: firstDay }, (_, index) => (
                <span key={`blank-${index}`} />
              ))}

              {Array.from({ length: daysInMonth }, (_, index) => {
                const day = index + 1;
                const isToday =
                  day === today.getDate() &&
                  month.getMonth() === today.getMonth() &&
                  month.getFullYear() === today.getFullYear();

                return (
                  <span key={day} className={isToday ? "today" : ""}>
                    {day}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
