import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import App from './App.jsx';
import { readConsent, recordConsent, clearTessaViewData, POLICY_VERSION, CONSENT_KEY } from './consent.js';
import './legal.css';
import { metadataClient } from './metadataClient.js';

const contact = 'fefnirdev@gmail.com';
const policyUrl = name => `?policy=${name}`;
const links = {
  youtube: 'https://www.youtube.com/t/terms', google: 'https://policies.google.com/privacy',
  partnerSites: 'https://policies.google.com/technologies/partner-sites',
  permissions: 'https://security.google.com/settings/security/permissions', twitch: 'https://www.twitch.tv/p/en/legal/terms-of-service/',
  twitchPrivacy: 'https://www.twitch.tv/p/en/legal/privacy-notice/', netlify: 'https://www.netlify.com/privacy/'
};
function External({href, children}) { return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>; }
function PolicyLinks() { return <nav className="legal-links" aria-label="Policies"><a href={policyUrl('privacy')} target="_blank" rel="noopener">Privacy Policy</a><a href={policyUrl('terms')} target="_blank" rel="noopener">Terms of Use</a></nav>; }
function Contact() { return <a href={`mailto:${contact}`}>{contact}</a>; }
function Privacy() { return <>
  <h1>Privacy Policy</h1><p>Development draft · Version {POLICY_VERSION}. Operator: Trevor Hansen, independent developer based in the United States. Last updated: December 11, 2026. Contact: <Contact/>.</p>
  <h2>1. About TessaView</h2><p>TessaView is an independent browser-based multiview utility using YouTube API Services and Twitch embedded services. It is not affiliated with or endorsed by these providers.</p>
  <h2>2. Information stored on your device</h2><p>We store the video and stream URLs you choose, individual and global queues, selected entries, playback positions, layout and interface preferences, and versioned acceptance and consent records (including the time of acceptance) in browser local storage. These are used to restore the application and your viewing session. TessaView has no centralized user playlist database or user accounts. We do not request or store Google or Twitch credentials, OAuth tokens, or private account information.</p>
  <h2>3. Metadata and technical information</h2><p>When you enable YouTube, YouTube video identifiers are sent to our Netlify metadata function and then to YouTube to retrieve public titles, audience designations and embedding eligibility. Upcoming entries may be checked before playback. Metadata is cached temporarily in browser memory. Netlify and other infrastructure providers may process IP addresses, browser information, timestamps, requested resources and related technical information for delivery, troubleshooting, security and abuse prevention. We do not intentionally log video IDs or API credentials in the metadata function. Provider logs may have separate retention practices.</p>
  <h2>4. YouTube and Google</h2><p>Loading an embedded player may transmit information to Google or YouTube even before playback, including video IDs, network and device information, referring site, account session information and player interactions. Third parties may place, access or recognize cookies or similar technologies, serve content and advertisements, and process information according to their own policies. We use YouTube’s Privacy-Enhanced Mode for the embedded player, which YouTube describes as serving non-personalized ads when ads are shown. This does not prevent all data collection or storage. The IFrame API script is still loaded from YouTube when needed. We do not control provider advertising or tracking systems. See the <External href={links.youtube}>YouTube Terms of Service</External>, <External href={links.google}>Google Privacy Policy</External>, <External href={links.partnerSites}>how Google uses information from sites or apps that use its services</External> and <External href={links.permissions}>Google account permissions</External>. TessaView does not request private Google account permissions.</p>
  <h2>5. Twitch</h2><p>Twitch embeds may likewise process device, network, account and playback information, use cookies or similar technology, and display advertisements. See the <External href={links.twitchPrivacy}>Twitch Privacy Notice</External> and <External href={links.twitch}>Twitch Terms of Service</External>.</p>
  <h2>6. Hosting, use and sharing</h2><p>We use data to provide the requested application, retrieve metadata, enforce content eligibility, maintain security and address user inquiries. Our hosting provider is Netlify; see its <External href={links.netlify}>privacy statement</External>. We may disclose information when legally required or necessary to protect the service or address unlawful activity. We do not sell personal information, operate our own behavioral advertising system or embed dedicated visitor analytics in this application. External services have their own practices.</p>
  <h2>7. Storage, choices and withdrawal</h2><p>Local storage supports application functionality. Third-party embeds can use their own storage and may collect or share personal data, including for advertising personalization. You may enable or disable YouTube and Twitch independently, separately from accepting the Terms of Use, or use local queue management without either provider. Privacy Preferences in the global toolbar lets you change or withdraw provider choices without deleting your queues, playback positions or layout. Changing preferences reloads the application and stops the current players; other open TessaView tabs receive the changed choice through browser storage events. Clear TessaView Data is a separate, destructive action that deletes local playlists, playback positions, preferences and the acceptance record. It does not clear independent provider cookies, account data, or infrastructure records. Browser privacy settings may also be used, but blocking storage or provider requests can prevent playback. This development consent flow remains subject to a final jurisdiction-specific review before launch.</p>
  <h2>8. Children and video eligibility</h2><p>The application is not directed to children under 13 and does not knowingly solicit their personal information. Before embedding YouTube videos we check audience designation and embedding eligibility; videos designated Made for Kids, and videos whose eligibility cannot be verified, are not embedded. An audience designation is not a viewer age determination. Contact us if a child has provided personal information inappropriately.</p>
  <h2>9. Retention and deletion</h2><p>Local user-entered queues and preferences remain until you remove them, reset the application or clear browser storage. Retrieved metadata is held temporarily in memory and is subject to applicable YouTube API retention requirements. Communications are retained as reasonably necessary to respond or comply with legal duties; infrastructure providers apply their own retention practices. Contact us for deletion of personal information held directly by the operator. When YouTube policy requires deletion of stored data related to a user upon request, we will delete it as soon as possible and within seven calendar days. Deleting TessaView data does not delete data held by YouTube; use YouTube or another authorized service supporting deletion for that purpose.</p>
  <h2>10. Your rights and international processing</h2><p>Depending on where you live, you may have rights to access, correct, delete, restrict, object to or obtain a copy of personal information, withdraw consent and complain to your local data protection authority. Necessary service processing may rely on provision of the requested service, security processing on legitimate interests where applicable, and legally required consent on your affirmative choice. Providers may process data internationally. Applicable transfer safeguards and local requirements will be reviewed before public launch. Contact <Contact/> to exercise applicable rights.</p>
  <h2>11. Communications and support</h2><p>If you email the developer, we process your email address and message to respond and investigate feedback. No donation or payment processing is currently integrated. If voluntary support is added, this policy will be updated to describe its provider and data handling.</p>
  <h2>12. Security and updates</h2><p>We take reasonable measures to protect the service, but no system is completely secure. Material changes to data use or these terms will require updated acceptance where applicable. Contact: <Contact/>.</p>
</>; }
function Terms() { return <>
  <h1>Terms of Use</h1><p>Development draft · Version {POLICY_VERSION}. Operator: Trevor Hansen, independent developer based in the United States. Last updated: December 11, 2026. Contact: <Contact/>.</p>
  <h2>1. Acceptance</h2><p>By using TessaView, you agree to these Terms of Use and acknowledge the Privacy Policy. You also agree to be bound by the <External href={links.youtube}>YouTube Terms of Service</External>. TessaView uses YouTube API Services. Twitch use is subject to the <External href={links.twitch}>Twitch Terms of Service</External>. If you do not agree, do not use the application.</p>
  <h2>2. Service and content</h2><p>TessaView is a free independent utility for organizing and watching supported third-party embedded videos and streams. It does not host or distribute the underlying audiovisual content. Content, trademarks and rights remain with their respective owners. Availability is determined by providers and rights holders.</p>
  <h2>3. Acceptable use</h2><p>Use TessaView for legitimate viewing. Do not artificially inflate views, watch time or advertising impressions, interfere with advertisements or native player functionality, circumvent access controls, violate intellectual property rights or applicable law, abuse API resources, distribute malicious software or interfere with the service.</p>
  <h2>4. Availability</h2><p>Features may change, be restricted or discontinued due to technical limitations, provider policies, security or law. We do not guarantee uninterrupted playback, preservation of locally stored data, video availability or credit for views or other engagement metrics.</p>
  <h2>5. Voluntary support</h2><p>Any future support or donations will be optional and will not unlock playback or preferential functionality. External payment provider terms may apply.</p>
  <h2>6. Disclaimer</h2><p>To the extent allowed by law, the service is provided as is and as available without guarantees of availability, accuracy or compatibility. The operator does not control third-party content, advertisements or restrictions. Nothing excludes rights or liabilities that cannot lawfully be excluded.</p>
  <h2>7. Changes and contact</h2><p>Material changes may require renewed acceptance. Questions, technical issues and concerns may be sent to <Contact/>.</p>
</>; }
function Welcome({choices, preferences = false}) {
  const [terms,setTerms] = useState(choices?.terms === true);
  const [youtube,setYoutube] = useState(choices?.youtube === true);
  const [twitch,setTwitch] = useState(choices?.twitch === true);
  const [declined,setDeclined] = useState(false);
  const [error,setError] = useState('');
  function save(youtubeChoice, twitchChoice) {
    if (recordConsent(localStorage, terms, youtubeChoice, twitchChoice)) {
      metadataClient.stop();
      window.location.replace(window.location.pathname);
    } else setError('Unable to save your choices. Please enable browser storage and try again.');
  }
  return <main className="legal-screen"><section className="legal-card">
    <h1>{declined ? 'TessaView is not enabled' : preferences ? 'Privacy Preferences' : 'Welcome to TessaView'}</h1>
    {declined ? <><p>Accept the Terms of Use to use TessaView. You can leave both providers disabled.</p><button onClick={()=>{setTerms(false);setYoutube(false);setTwitch(false);setDeclined(false);}}>Review policies</button></> : <>
      <p>Manage local queues without embedded services, or enable the providers you want to use. No TessaView account is required.</p>
      <PolicyLinks/>
      <p>We store queues, playback positions, preferences and your choices in your browser. Provider choices are optional and off by default for new acceptance. Changing choices stops current playback, but does not clear your queues or preferences.</p>
      <label><input type="checkbox" checked={terms} disabled={preferences && choices?.terms === true} onChange={e=>setTerms(e.target.checked)}/> I accept the Terms of Use, including the YouTube Terms of Service, and acknowledge the Privacy Policy.</label>
      <label><input type="checkbox" checked={youtube} onChange={e=>setYoutube(e.target.checked)}/> <span><strong>Enable YouTube.</strong> Allow Google/YouTube to receive video selections, device and network information and use cookies or similar technologies for embedded playback and advertising. Video identifiers are sent via Netlify for metadata checks. Privacy-Enhanced Mode does not eliminate data processing. <External href={links.google}>Google Privacy Policy</External> · <External href={links.partnerSites}>Google partner-site data use</External>.</span></label>
      <label><input type="checkbox" checked={twitch} onChange={e=>setTwitch(e.target.checked)}/> <span><strong>Enable Twitch.</strong> Allow Twitch to receive stream selections, device and network information and use cookies or similar technologies for embedded playback and advertising, including personalization where applicable. <External href={links.twitchPrivacy}>Twitch Privacy Notice</External>.</span></label>
      <p>Change or withdraw either choice at any time in Privacy Preferences in the global toolbar. Links to provider sites open those sites only when you follow them; their own policies apply.</p>
      {error && <p role="alert">{error}</p>}
      <div className="legal-actions"><button disabled={!terms} onClick={()=>save(youtube,twitch)}>Save Preferences &amp; Continue</button><button disabled={!terms} onClick={()=>save(false,false)}>Disable Both &amp; Continue</button>{preferences ? <a href={window.location.pathname}>Cancel</a> : <button onClick={()=>setDeclined(true)}>Decline Terms</button>}</div>
    </>}
    <p className="legal-note">Development version · Policy review required before public launch.</p>
  </section></main>;
}
export default function LegalGate() {
  const params = new URLSearchParams(window.location.search);
  const policy = params.get('policy');
  const preferences = params.get('preferences') === '1';
  const [choices,setChoices] = useState(()=>readConsent(localStorage));
  useEffect(() => {
    function changed(event) {
      if (event.storageArea !== localStorage || (event.key !== CONSENT_KEY && event.key !== null)) return;
      if (event.key === CONSENT_KEY && event.oldValue === event.newValue) return;
      metadataClient.stop();
      window.location.reload();
    }
    function restored(event) { if (event.persisted) window.location.reload(); }
    window.addEventListener('storage', changed);
    window.addEventListener('pageshow', restored);
    return () => { window.removeEventListener('storage', changed); window.removeEventListener('pageshow', restored); };
  }, []);
  if (policy === 'privacy' || policy === 'terms') return <main className="legal-screen"><article className="legal-card legal-document"><a href={window.location.pathname}>Back to TessaView</a>{policy === 'privacy' ? <Privacy/> : <Terms/>}<PolicyLinks/></article></main>;
  function reset() {
    if (!window.confirm('Clear all TessaView queues, playback positions, layouts, preferences and policy acceptance from this browser? This cannot be undone. Close any other TessaView tabs first.')) return;
    metadataClient.stop();
    flushSync(()=>setChoices(null));
    try { clearTessaViewData(localStorage); }
    catch { window.alert('Could not clear all browser storage. Please clear TessaView site data in browser settings before using the application again.'); return; }
    window.location.reload();
  }
  function openPrivacy() {
    metadataClient.stop();
    window.location.assign('?preferences=1');
  }
  return choices && !preferences ? <App choices={choices} onReset={reset} onPrivacy={openPrivacy}/> : <Welcome choices={choices} preferences={preferences && !!choices}/>;
}
