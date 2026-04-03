const AWS = require('aws-sdk')
const crypto = require('crypto')

const ddb = new AWS.DynamoDB.DocumentClient()
const s3 = new AWS.S3()
const tableName = process.env.BLOG_TABLE_NAME
const bucketName = process.env.BLOG_BUCKET_NAME
const adminUsername = process.env.BLOG_ADMIN_USERNAME || 'admin'
const adminPassword = process.env.BLOG_ADMIN_PASSWORD || 'ChangeMe123!'
const authSecret = process.env.BLOG_AUTH_SECRET || 'replace-this-in-production'
const tokenTtlMs = 12 * 60 * 60 * 1000

const jsonHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type,authorization',
  'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS'
}

function json(statusCode, data) {
  return { statusCode, headers: jsonHeaders, body: JSON.stringify(data) }
}

function parseBody(event) {
  try {
    return event?.body ? JSON.parse(event.body) : {}
  } catch (_) {
    return {}
  }
}

function nowIso() {
  return new Date().toISOString()
}

function toBase64Url(input) {
  return Buffer.from(input).toString('base64url')
}

function fromBase64Url(input) {
  return Buffer.from(input, 'base64url').toString('utf8')
}

function sign(payload) {
  return crypto.createHmac('sha256', authSecret).update(payload).digest('base64url')
}

function createToken(username) {
  const payload = toBase64Url(
    JSON.stringify({
      username,
      exp: Date.now() + tokenTtlMs
    })
  )
  const signature = sign(payload)
  return `${payload}.${signature}`
}

function safeEqual(a, b) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return crypto.timingSafeEqual(left, right)
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payload, signature] = parts
  if (!safeEqual(sign(payload), signature)) return null
  try {
    const decoded = JSON.parse(fromBase64Url(payload))
    if (typeof decoded?.exp !== 'number' || decoded.exp < Date.now()) return null
    return decoded
  } catch (_) {
    return null
  }
}

function getAuthPayload(event) {
  const authHeader = event?.headers?.authorization || event?.headers?.Authorization || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  return verifyToken(token)
}

function sortByPublishedDesc(items) {
  return items.sort((a, b) => {
    const left = new Date(a.publishedAt || a.createdAt || 0).getTime()
    const right = new Date(b.publishedAt || b.createdAt || 0).getTime()
    return right - left
  })
}

function postToPublicMeta(post) {
  return {
    postId: post.postId,
    title: post.title,
    summary: post.summary,
    visible: !!post.visible,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt
  }
}

async function listAllPosts() {
  const result = await ddb.scan({ TableName: tableName }).promise()
  return Array.isArray(result.Items) ? result.Items : []
}

async function getPost(postId) {
  const result = await ddb.get({ TableName: tableName, Key: { postId } }).promise()
  return result.Item || null
}

async function getContentByKey(key) {
  const result = await s3.getObject({ Bucket: bucketName, Key: key }).promise()
  return result.Body ? result.Body.toString('utf8') : ''
}

exports.handler = async (event) => {
  const method = event?.requestContext?.http?.method || event?.httpMethod || 'GET'
  const rawPath = event?.requestContext?.http?.path || event?.rawPath || '/'

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: jsonHeaders, body: '' }
  }

  if (method === 'GET' && rawPath === '/api/health') return json(200, { status: 'ok', service: 'blog' })

  if (method === 'POST' && rawPath === '/api/admin/login') {
    const body = parseBody(event)
    if (body.username !== adminUsername || body.password !== adminPassword) {
      return json(401, { message: '账号或密码错误' })
    }
    return json(200, { token: createToken(body.username) })
  }

  if (rawPath.startsWith('/api/admin/')) {
    const auth = getAuthPayload(event)
    if (!auth) return json(401, { message: '未授权' })
  }

  if (method === 'POST' && rawPath === '/api/admin/upload-image') {
    const body = parseBody(event)
    const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64 : ''
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'application/octet-stream'
    const fileName = typeof body.fileName === 'string' ? body.fileName : 'image'
    if (!mimeType.startsWith('image/')) return json(400, { message: '仅支持图片文件' })
    if (!dataBase64) return json(400, { message: '图片内容为空' })
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
    const key = `images/${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeName}`
    const buffer = Buffer.from(dataBase64, 'base64')
    await s3
      .putObject({
        Bucket: bucketName,
        Key: key,
        Body: buffer,
        ContentType: mimeType
      })
      .promise()
    const region = process.env.AWS_REGION || 'ap-northeast-1'
    const url = `https://${bucketName}.s3.${region}.amazonaws.com/${key}`
    return json(200, { url, key })
  }

  if (method === 'POST' && rawPath === '/api/admin/posts') {
    const body = parseBody(event)
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const summary = typeof body.summary === 'string' ? body.summary.trim() : ''
    const content = typeof body.content === 'string' ? body.content : ''
    const visible = body.visible !== false
    if (!title) return json(400, { message: '标题不能为空' })
    if (!content) return json(400, { message: '正文不能为空' })
    const postId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex')
    const createdAt = nowIso()
    const publishedAt = typeof body.publishedAt === 'string' ? body.publishedAt : createdAt
    const contentKey = `posts/${postId}.html`

    await s3
      .putObject({
        Bucket: bucketName,
        Key: contentKey,
        Body: content,
        ContentType: 'text/html; charset=utf-8'
      })
      .promise()

    const item = {
      postId,
      title,
      summary,
      contentKey,
      visible,
      createdAt,
      updatedAt: createdAt,
      publishedAt
    }

    await ddb
      .put({
        TableName: tableName,
        Item: item
      })
      .promise()

    return json(201, { post: postToPublicMeta(item) })
  }

  if (method === 'GET' && rawPath === '/api/admin/posts') {
    const items = await listAllPosts()
    return json(200, { posts: sortByPublishedDesc(items).map(postToPublicMeta) })
  }

  const adminPostMatch = rawPath.match(/^\/api\/admin\/posts\/([^/]+)$/)
  if (method === 'GET' && adminPostMatch) {
    const postId = decodeURIComponent(adminPostMatch[1])
    const post = await getPost(postId)
    if (!post) return json(404, { message: '博客不存在' })
    const content = await getContentByKey(post.contentKey)
    return json(200, { ...postToPublicMeta(post), content })
  }

  const visibilityMatch = rawPath.match(/^\/api\/admin\/posts\/([^/]+)\/visibility$/)
  if (method === 'PATCH' && visibilityMatch) {
    const postId = decodeURIComponent(visibilityMatch[1])
    const body = parseBody(event)
    const visible = !!body.visible
    const post = await getPost(postId)
    if (!post) return json(404, { message: '博客不存在' })
    const updatedAt = nowIso()
    await ddb
      .update({
        TableName: tableName,
        Key: { postId },
        UpdateExpression: 'SET visible = :visible, updatedAt = :updatedAt',
        ExpressionAttributeValues: { ':visible': visible, ':updatedAt': updatedAt }
      })
      .promise()
    return json(200, { post: { ...postToPublicMeta(post), visible, updatedAt } })
  }

  if (method === 'GET' && rawPath === '/api/public/posts') {
    const items = await listAllPosts()
    const posts = items.filter((item) => item.visible).map(postToPublicMeta)
    return json(200, { posts: sortByPublishedDesc(posts) })
  }

  const publicPostMatch = rawPath.match(/^\/api\/public\/posts\/([^/]+)$/)
  if (method === 'GET' && publicPostMatch) {
    const postId = decodeURIComponent(publicPostMatch[1])
    const post = await getPost(postId)
    if (!post || !post.visible) return json(404, { message: '博客不存在' })
    const content = await getContentByKey(post.contentKey)
    return json(200, { ...postToPublicMeta(post), content })
  }

  return json(404, { message: 'Not Found' })
}
