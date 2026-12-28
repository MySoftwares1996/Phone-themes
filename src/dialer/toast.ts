import {ToastAndroid} from 'react-native';

export const toast = (msg: string) => ToastAndroid.show(msg, ToastAndroid.SHORT);
