import { Construct } from 'constructs';
import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as path from 'path';

export class AiAssistantFunction extends Construct {
  public readonly fn: lambda.Function;

  constructor(
    scope: Construct,
    id: string,
    props: { metadataTable: dynamodb.ITable; contentBucket: s3.IBucket }
  ) {
    super(scope, id);

    this.fn = new lambda.Function(this, 'Handler', {
      runtime: lambda.Runtime.NODEJS_18_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../../bin/lambda/ai/chat')),
      timeout: cdk.Duration.seconds(30),
      environment: {
        BLOG_TABLE_NAME: props.metadataTable.tableName,
        BLOG_BUCKET_NAME: props.contentBucket.bucketName,
        BLOG_ADMIN_USERNAME: 'admin',
        BLOG_ADMIN_PASSWORD: 'ChangeMe123!',
        BLOG_AUTH_SECRET: 'replace-this-in-production'
      }
    });

    props.metadataTable.grantReadWriteData(this.fn);
    props.contentBucket.grantReadWrite(this.fn);
  }
}
