import type { Metadata } from 'expo-router/server';
import { openBrowserAsync } from 'expo-web-browser';
import { View } from 'react-native';

import { Button, Card, Screen, T } from '@/components/kit';

// Google Play links to this page, so it must stay true to what the code does.
// Change it, and UPDATED, whenever the app starts storing or sending something new.
const UPDATED = '25 December 2026';
const CONTACT = 'https://github.com/captaincool21/Dutch-It/issues';

const SECTIONS: { title: string; points: string[] }[] = [
  {
    title: 'In short',
    points: [
      'No account, no ads, no tracking. We never sell your data.',
      'Bill photos are read on your device and are never sent to us.',
      'A bill goes online only if you share it by link or code. It is deleted 14 days after its last change.',
    ],
  },
  {
    title: 'What stays on your device',
    points: [
      'Your name and UPI ID, friends, groups, expenses, balances, notes and receipt photos.',
      'The camera and your photos are used only when you scan a bill or attach a receipt.',
      "If your phone's own backup is on (such as Google or iCloud backup), it may keep a copy in your Google or Apple account. We can't see it.",
      'In a web browser, this data is kept in that browser.',
    ],
  },
  {
    title: 'What goes online when you share a bill',
    points: [
      'The bill: the restaurant or shop, date, items, prices, taxes and discounts.',
      "The people on it: names, who had what, and the no-alcohol, veg-only and “It's on us” choices.",
      "Payment details: who paid, their UPI ID if it was added, and what has been paid back. The app may fill in a UPI ID you saved earlier.",
      'A scrambled fingerprint of a random key made on each phone, so that one phone holds one place on the bill.',
      'A scrambled fingerprint of your internet address, kept for up to an hour to stop people guessing codes.',
    ],
  },
  {
    title: 'Who can see a shared bill',
    points: [
      'Anyone with the link or code can see the restaurant or shop and the names, and can join. After joining they can see the whole bill, including the UPI ID.',
      'Send the link only to people who were there, and ask before adding details about someone else.',
    ],
  },
  {
    title: 'Companies that help run the app',
    points: [
      'Upstash stores shared bills.',
      'Expo hosts our server and website. Like any web host, it may log technical details such as internet addresses.',
      'Razorpay runs the card, wallet and net banking page, if you use it. We send it the amount, the way of paying and a short note, which can include names. You type your payment details on its page, and we never see them.',
      'These companies may keep data outside India. Everything is sent over an encrypted connection.',
    ],
  },
  {
    title: 'Paying and sharing with other apps',
    points: [
      "When you pay by UPI, your UPI app gets the other person's name and UPI ID, the amount and a note. The payment happens in that app.",
      'When you share a split, a backup or a spreadsheet, it goes to the app you pick.',
      "Those apps follow their own privacy policies.",
    ],
  },
  {
    title: 'Deleting your data',
    points: [
      "On your phone: uninstall Dutch It, or clear its storage in the phone's settings. In a browser, clear the site's data. Delete phone backups in your Google or Apple account.",
      'Shared bills: they are deleted by themselves 14 days after the last change. To have one deleted sooner, contact us.',
    ],
  },
  {
    title: 'Children',
    points: ['Dutch It is not meant for children, and we do not knowingly collect their data.'],
  },
  {
    title: 'Changes and contact',
    points: [
      'If the app starts handling data differently, we will update this page and its date.',
      "For questions, or to see, correct or delete data about you, contact the developer, captaincool21, with the button below. That page is public, so don't post bill codes, UPI IDs or other private details there. Ask for a private way to send them.",
    ],
  },
];

/** The web page's title and description. */
export function generateMetadata(): Metadata {
  return { title: 'Dutch It privacy policy', description: 'What Dutch It keeps on your phone, what goes online, and how to delete it.' };
}

export default function PrivacyScreen() {
  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <T variant="title">Dutch It privacy policy</T>
        <T variant="small" muted>{`Last updated ${UPDATED}`}</T>
      </View>
      {SECTIONS.map(({ title, points }) => (
        <Card key={title}>
          <T variant="heading">{title}</T>
          {points.map((point) => (
            <View key={point} style={{ flexDirection: 'row', gap: 8 }}>
              <T muted>•</T>
              <T style={{ flex: 1 }}>{point}</T>
            </View>
          ))}
        </Card>
      ))}
      <Button title="Contact us" icon="chat" kind="secondary" onPress={() => openBrowserAsync(CONTACT)} />
    </Screen>
  );
}
