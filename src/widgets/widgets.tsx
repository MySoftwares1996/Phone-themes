import { memo } from 'react';

import { ErrorBoundary, widgetFallback } from '../support/ErrorBoundary';
import { HostedWidget } from './HostedWidget';
import { type WidgetProps } from './parts/shared';
import { ClockWidget, WorldClockWidget } from './parts/clock';
import { WeatherWidget } from './parts/weather';
import { CalendarWidget } from './parts/calendar';
import { MusicWidget, BatteryWidget, SuggestedWidget, AppWidget, FavouritesWidget, CallsWidget } from './parts/device';
import { NotesWidget, WeightWidget } from './parts/notes';
import { PhotosWidget } from './parts/photos';
import { StepsWidget } from './parts/steps';
import { CountdownWidget } from './parts/countdown';
import { ShortcutsWidget } from './parts/shortcuts';
import { MoneyWidget } from './parts/money';

/** Drawn again only when something about it changes, not with each step of the page round it. */
export const WidgetView = memo(function WidgetView(props: WidgetProps) {
  // One widget that fails draws a small card instead of taking the whole home screen down with it.
  return (
    <ErrorBoundary where={`Widget ${props.widget.type}`} fallback={widgetFallback} resetKey={props.widget}>
      <Widget {...props} />
    </ErrorBoundary>
  );
});

function Widget(props: WidgetProps) {
  switch (props.widget.type) {
    case 'clock':
      return <ClockWidget {...props} />;
    case 'weather':
      return <WeatherWidget {...props} />;
    case 'calendar':
      return <CalendarWidget {...props} />;
    case 'music':
      return <MusicWidget {...props} />;
    case 'photos':
      return <PhotosWidget {...props} />;
    case 'battery':
      return <BatteryWidget {...props} />;
    case 'suggested':
      return <SuggestedWidget {...props} />;
    case 'notes':
      return <NotesWidget {...props} />;
    case 'weight':
      return <WeightWidget {...props} />;
    case 'app':
      return <AppWidget {...props} />;
    case 'worldclock':
      return <WorldClockWidget {...props} />;
    case 'favourites':
      return <FavouritesWidget {...props} />;
    case 'calls':
      return <CallsWidget {...props} />;
    case 'countdown':
      return <CountdownWidget {...props} />;
    case 'steps':
      return <StepsWidget {...props} />;
    case 'shortcuts':
      return <ShortcutsWidget {...props} />;
    case 'money':
      return <MoneyWidget {...props} />;
    case 'android':
      return <HostedWidget {...props} />;
  }
}

export type { WidgetProps } from './parts/shared';
