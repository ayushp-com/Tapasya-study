import InfoPage, { CONTACT_EMAIL } from "@/components/InfoPage";

export const metadata = { title: "Privacy Policy | Tapasya.study" };

export default function Privacy() {
  return (
    <InfoPage title="Privacy Policy">
      <p>Last updated: 8 December 2026</p>

      <h2>What we collect</h2>
      <ul>
        <li>Account details from Google or email sign-up, such as your name and email address.</li>
        <li>Profile details you enter: display name, username, age, country, time zone, exam or goal, education level, target year and subjects.</li>
        <li>Study activity: timer sessions, break reasons and tasks.</li>
        <li>What you post: group messages, reactions, community posts, comments and votes.</li>
      </ul>

      <h2>Browser extension</h2>
      <p>If you install the Tapasya Focus extension, it can record the websites you visit (domain and page title, and for videos the video and channel), how long you spend on them, and pages closed by strict mode. This is saved to your account to show your focus analysis. Without the extension, none of this is collected.</p>

      <h2>What others can see</h2>
      <p>Your username, study status, subject and study time can appear to other users in World and in your groups. Group members can read group messages. Community posts are visible to other users.</p>

      <h2>Where it is stored</h2>
      <p>Account and app data is stored with Supabase. Sign-in uses Google if you choose it. Some settings and cached data stay in your browser’s local storage. We do not sell your data.</p>

      <h2>Your choices</h2>
      <p>You can edit your profile in the app and remove the extension at any time. To get a copy of your data, or to delete your account and data, email <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: "#ff7628" }}>{CONTACT_EMAIL}</a>.</p>

      <h2>Students under 18</h2>
      <p>If you are under 18, use Tapasya with a parent or guardian’s permission.</p>

      <h2>Changes</h2>
      <p>If this policy changes, we will update this page and the date above.</p>
    </InfoPage>
  );
}
