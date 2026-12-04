import { DashboardCalendar } from "../components/Calendar";
import { PageHeader } from "../components/ui";

export function CalendarPage() {
  return (
    <div className="page calendar-page">
      <PageHeader
        eyebrow="Schedule"
        title="Calendar"
        description="Plan your meetings and deadlines. Select a day to see its agenda."
      />
      <DashboardCalendar expanded />
    </div>
  );
}
