import {createContext, useContext} from 'react';
import type {ContactPerson} from '../logic/contacts';

export type ContactRoute =
  | {kind: 'contact'; contactId: number}
  | {kind: 'number'; number: string; name?: string | null}
  | {kind: 'edit'; contactId: number; addNumber?: string}
  | {kind: 'new'; number?: string};

export interface ContactUI {
  openContact: (contactId: number) => void;
  openNumber: (number: string, name?: string | null) => void;
  newContact: (number?: string) => void;
  editContact: (contactId: number, addNumber?: string) => void;
  /** "Create New Contact" / "Add to Existing Contact" for a number. */
  offerAdd: (number: string) => void;
  /** Pick one person from the address book. */
  pickContact: (title: string, onPick: (p: ContactPerson) => void) => void;
}

export const ContactCtx = createContext<ContactUI | null>(null);
export function useContactUI(): ContactUI {
  const v = useContext(ContactCtx);
  if (!v) throw new Error('useContactUI outside ContactUIProvider');
  return v;
}
