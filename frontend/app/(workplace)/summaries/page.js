import { PlaceholderPage } from "../../../components/PlaceholderPage";

export default function SummariesPage() {
  return (
    <PlaceholderPage
      badge="Preview"
      title="Meeting Summaries"
      description="Automated meeting summaries and transcripts are not enabled in this workspace."
      details={[
        "Add agenda topics and descriptions when scheduling a meeting so attendees know what to expect.",
        "Review past sessions under Meetings → Recent.",
      ]}
    />
  );
}
