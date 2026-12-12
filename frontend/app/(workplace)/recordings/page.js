import { PlaceholderPage } from "../../../components/PlaceholderPage";

export default function RecordingsPage() {
  return (
    <PlaceholderPage
      badge="Preview"
      title="Recordings"
      description="Cloud and local video recording is not enabled in this workspace."
      details={[
        "Completed and past meetings are listed under Meetings → Recent.",
        "Start or schedule a live meeting from Home or Meetings at any time.",
      ]}
    />
  );
}
