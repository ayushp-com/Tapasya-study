import InfoPage, { CONTACT_EMAIL } from "@/components/InfoPage";

export const metadata = { title: "Contact | Tapasya.study" };

export default function Contact() {
  return (
    <InfoPage title="Contact">
      <p>For bugs, ideas, reports about another user, or requests about your data, write to us.</p>
      <p><a href={`mailto:${CONTACT_EMAIL}`} style={{ color: "#ff7628" }}>{CONTACT_EMAIL}</a></p>
    </InfoPage>
  );
}
