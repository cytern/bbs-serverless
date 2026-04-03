import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { AiStarterStack } from '../lib/stack/ai-starter-stack';

const app = new cdk.App();
const region = process.env.AWS_REGION || 'ap-east-1';

new AiStarterStack(app, 'AiStarterStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region
  },
  synthesizer: new cdk.LegacyStackSynthesizer()
});

app.synth();
