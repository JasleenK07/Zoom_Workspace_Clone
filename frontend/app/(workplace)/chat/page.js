import { PlaceholderPage } from "../../../components/PlaceholderPage";

export default function ChatPage() {
  return (
    <PlaceholderPage
      badge="Preview"
      title="Team Chat"
      description="Team channels and persistent direct messaging are not yet available in this workspace."
      details={[
        "Use Home or Meetings to start an instant meeting, join with an ID or link, or schedule upcoming calls.",
        "Share meeting invitation links directly with attendees to collaborate in a live room.",
      ]}
    />
  );
}
