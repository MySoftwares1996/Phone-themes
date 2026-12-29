import { createContext, useContext, useState, type ComponentProps } from 'react';
import { ScrollView } from 'react-native';

import { SOFT_SCROLL } from './softScroll';

const Hold = createContext<(still: boolean) => void>(() => {});

/** For what is carried by a finger on such a page: `true` as it is lifted, `false` as it is put down. */
export const usePageHold = () => useContext(Hold);

/**
 * A page that scrolls, but stands still while something on it is carried: the phone would take the finger away for
 * scrolling as soon as it goes up or down. What is on the page is not drawn again for that.
 */
export function PageScroll({ scrollEnabled = true, children, ...props }: ComponentProps<typeof ScrollView>) {
  const [still, setStill] = useState(false);
  return (
    <ScrollView {...SOFT_SCROLL} {...props} scrollEnabled={scrollEnabled && !still}>
      <Hold value={setStill}>{children}</Hold>
    </ScrollView>
  );
}
