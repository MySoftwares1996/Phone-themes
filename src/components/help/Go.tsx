import { useOpenPage, type SettingsPage } from './nav';
import { Row, type RowProps } from './ui';

/** A row that opens a further page of Settings. */
export function Go({ page, at, ...row }: Omit<RowProps, 'onPress' | 'chevron' | 'right'> & { page: SettingsPage; at?: number }) {
  const open = useOpenPage();
  return <Row {...row} onPress={() => open(page, at)} chevron />;
}
