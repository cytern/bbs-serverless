import { Construct } from 'constructs';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as lambda from 'aws-cdk-lib/aws-lambda';

export class AiHttpApi extends Construct {
  public readonly api: apigwv2.HttpApi;
  public readonly baseUrl: string;

  constructor(scope: Construct, id: string, props: { aiFn: lambda.IFunction; publicPageUrl: string; adminPageUrl: string }) {
    super(scope, id);

    this.api = new apigwv2.HttpApi(this, 'Api', {
      corsPreflight: {
        allowHeaders: ['content-type', 'authorization'],
        allowMethods: [
          apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.GET,
          apigwv2.CorsHttpMethod.PATCH,
          apigwv2.CorsHttpMethod.OPTIONS
        ],
        allowOrigins: ['*']
      }
    });

    const aiIntegration = new integrations.HttpLambdaIntegration('BlogInt', props.aiFn);
    const publicPageIntegration = new integrations.HttpUrlIntegration('PublicPageInt', props.publicPageUrl);
    const adminPageIntegration = new integrations.HttpUrlIntegration('AdminPageInt', props.adminPageUrl);
    this.api.addRoutes({ path: '/', methods: [apigwv2.HttpMethod.GET], integration: publicPageIntegration });
    this.api.addRoutes({ path: '/admin', methods: [apigwv2.HttpMethod.GET], integration: adminPageIntegration });
    this.api.addRoutes({ path: '/api/admin/login', methods: [apigwv2.HttpMethod.POST], integration: aiIntegration });
    this.api.addRoutes({ path: '/api/admin/posts', methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST], integration: aiIntegration });
    this.api.addRoutes({ path: '/api/admin/posts/{id}', methods: [apigwv2.HttpMethod.GET], integration: aiIntegration });
    this.api.addRoutes({ path: '/api/admin/posts/{id}/visibility', methods: [apigwv2.HttpMethod.PATCH], integration: aiIntegration });
    this.api.addRoutes({ path: '/api/admin/upload-image', methods: [apigwv2.HttpMethod.POST], integration: aiIntegration });
    this.api.addRoutes({ path: '/api/public/posts', methods: [apigwv2.HttpMethod.GET], integration: aiIntegration });
    this.api.addRoutes({ path: '/api/public/posts/{id}', methods: [apigwv2.HttpMethod.GET], integration: aiIntegration });
    this.api.addRoutes({ path: '/api/health', methods: [apigwv2.HttpMethod.GET], integration: aiIntegration });
    this.baseUrl = this.api.apiEndpoint;
  }
}
