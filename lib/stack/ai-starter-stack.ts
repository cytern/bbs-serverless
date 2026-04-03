import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as path from 'path';
import { Construct } from 'constructs';
import { AiAssistantFunction } from '../constructs/ai-assistant-function';
import { AiHttpApi } from '../constructs/ai-http-api';

export class AiStarterStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const metadataTable = new dynamodb.Table(this, 'BlogMetadataTable', {
      partitionKey: { name: 'postId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });

    const contentBucket = new s3.Bucket(this, 'BlogContentBucket', {
      cors: [
        {
          allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.PUT],
          allowedOrigins: ['*'],
          allowedHeaders: ['*']
        }
      ],
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ACLS,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true
    });
    contentBucket.addToResourcePolicy(
      new iam.PolicyStatement({
        principals: [new iam.AnyPrincipal()],
        actions: ['s3:GetObject'],
        resources: [`${contentBucket.bucketArn}/images/*`]
      })
    );
    const webBucket = new s3.Bucket(this, 'BlogWebBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ACLS,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true
    });
    webBucket.addToResourcePolicy(
      new iam.PolicyStatement({
        principals: [new iam.AnyPrincipal()],
        actions: ['s3:GetObject'],
        resources: [`${webBucket.bucketArn}/*`]
      })
    );
    new s3deploy.BucketDeployment(this, 'BlogWebDeployment', {
      destinationBucket: webBucket,
      sources: [s3deploy.Source.asset(path.join(__dirname, '../../bin/web'))]
    });

    const aiAssistant = new AiAssistantFunction(this, 'AiAssistant', {
      metadataTable,
      contentBucket
    });
    const httpApi = new AiHttpApi(this, 'AiHttpApi', {
      aiFn: aiAssistant.fn,
      publicPageUrl: `https://${webBucket.bucketRegionalDomainName}/index.html`,
      adminPageUrl: `https://${webBucket.bucketRegionalDomainName}/admin.html`
    });

    new cdk.CfnOutput(this, 'PublicBlogUrl', {
      value: `${httpApi.baseUrl}/`
    });

    new cdk.CfnOutput(this, 'AdminBlogUrl', {
      value: `${httpApi.baseUrl}/admin`
    });

    new cdk.CfnOutput(this, 'CustomDomainHint', {
      value: 'https://bbs.cytern.click'
    });

    new cdk.CfnOutput(this, 'MetadataTableName', {
      value: metadataTable.tableName
    });

    new cdk.CfnOutput(this, 'ContentBucketName', {
      value: contentBucket.bucketName
    });

    new cdk.CfnOutput(this, 'WebBucketName', {
      value: webBucket.bucketName
    });
  }
}
