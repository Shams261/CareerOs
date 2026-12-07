import { redirect } from 'next/navigation';

/**
 * The revision deck's old address (WI-032). Since WI-159 its cards are "Quiz me" in the Due
 * list on the Roadmap page (Rumi's Grill Me on that item); a bookmark lands there.
 */
export default function Deck() {
  redirect('/roadmap#due');
}
