const { createServer } = require('http')
const { parse } = require('url')
const next = require('next')

const dev = false
const hostname = 'localhost'
const port = parseInt(process.env.PORT || '3443', 10)

console.log('Initializing Next.js...')
console.log('Port: ' + port)
console.log('Mode: ' + (dev ? 'development' : 'production'))

const app = next({ dev, hostname, port, dir: __dirname })
const handle = app.getRequestHandler()

app.prepare()
  .then(() => {
    createServer(async (req, res) => {
      try {
        const parsedUrl = parse(req.url, true)
        await handle(req, res, parsedUrl)
      } catch (err) {
        console.error('Request error:', req.url, err)
        res.statusCode = 500
        res.end('Internal server error')
      }
    }).listen(port, (err) => {
      if (err) throw err
      console.log('IntegraOS ready on http://' + hostname + ':' + port)
    })
  })
  .catch((err) => {
    console.error('Failed to start server:', err)
    process.exit(1)
  })
