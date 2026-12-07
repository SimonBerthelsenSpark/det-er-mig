import type { Config } from '../config.js';
import { ConsoleSmsProvider } from './ConsoleSmsProvider.js';
import type { SmsProvider } from './SmsProvider.js';
import { TwilioSmsProvider } from './TwilioSmsProvider.js';

export function createSmsProvider(c: Config): SmsProvider {
  switch (c.SMS_PROVIDER) {
    case 'twilio':
      return new TwilioSmsProvider({
        accountSid: c.TWILIO_ACCOUNT_SID!,
        authToken: c.TWILIO_AUTH_TOKEN!,
        messagingServiceSid: c.TWILIO_MESSAGING_SERVICE_SID!,
      });
    case 'gatewayapi':
      // Dansk alternativ. Implementeres efter leverandørens aktuelle API-dokumentation, når aftalen er på plads.
      throw new Error('GatewayAPI-provider er ikke implementeret endnu – afventer valg af dansk SMS-leverandør.');
    case 'console':
      return new ConsoleSmsProvider(c.APP_ENV);
  }
}
export * from './SmsProvider.js';
