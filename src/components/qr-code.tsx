// Thin wrapper around the react-native-qrcode-svg library so QR codes drawn
// anywhere in the app (course session QR, student ID QR) automatically
// match light/dark mode. `value` is the raw text to encode — see
// data/attendance-repository.ts's encodeQrPayload() for what actually gets
// passed in here.
//
// Forwards a handle with `toDataURL` so a parent screen (e.g. the
// lecturer's Session tab) can grab the rendered QR as base64 PNG data and
// save it to Photos — see lecturer-session-screen.tsx's handleSaveQr.

import { forwardRef, useImperativeHandle, useRef } from 'react';
import QRCode from 'react-native-qrcode-svg';

export type QrCodeProps = {
  value: string;
  size?: number;
};

export type QrCodeHandle = {
  toDataURL: (callback: (dataURL: string) => void) => void;
};

export const QrCode = forwardRef<QrCodeHandle, QrCodeProps>(function QrCode({ value, size = 220 }, ref) {
  // react-native-qrcode-svg exposes its internal ref (with toDataURL) via
  // this `getRef` callback prop rather than a normal React ref.
  const internalRef = useRef<{ toDataURL: (callback: (dataURL: string) => void) => void } | null>(null);

  useImperativeHandle(ref, () => ({
    toDataURL: (callback) => internalRef.current?.toDataURL(callback),
  }));

  return (
    <QRCode
      value={value}
      size={size}
      // Always black-on-white, regardless of app theme. Camera scanners
      // (and ML Kit/AVFoundation barcode readers in particular) are
      // unreliable at reading inverted-polarity QR codes — in dark mode
      // this used to render white modules on a black background, which is
      // why scans were silently failing to register.
      color="#000000"
      backgroundColor="#ffffff"
      ecl="M"
      getRef={(component) => {
        internalRef.current = component;
      }}
    />
  );
});
