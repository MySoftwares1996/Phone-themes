import React from 'react';
import { View } from 'react-native';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text} from '../../design/systemFont';
import {Native} from '../native';

/** If a screen crashes while drawing, show a calm retry page instead of closing the app. */
export class ErrorBoundary extends React.Component<{children: React.ReactNode; safe?: string}, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() {
    return {failed: true};
  }
  componentDidCatch(error: Error) {
    Native.log('error', `screen crashed: ${error.message}`.slice(0, 300));
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: '#101114'}}>
        <Text style={{color: '#fff', fontSize: 20, fontWeight: '700', textAlign: 'center'}}>Something went wrong</Text>
        <Text style={{color: '#aab', fontSize: 14.5, marginTop: 8, textAlign: 'center'}}>{this.props.safe ?? 'Your calls and contacts are safe.'}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => this.setState({failed: false})}
          style={{marginTop: 22, backgroundColor: '#0a84ff', borderRadius: 24, paddingHorizontal: 28, paddingVertical: 12}}>
          <Text style={{color: '#fff', fontSize: 16, fontWeight: '600'}}>Try Again</Text>
        </Pressable>
      </View>
    );
  }
}
