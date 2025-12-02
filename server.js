const { createServer } = require('https')
const { parse } = require('url')
const next = require('next')
const fs = require('fs')
const path = require('path')
const os = require('os')
const forge = require('node-forge')

const dev = false
const hostname = '0.0.0.0'
const port = parseInt(process.env.PORT || '3443', 10)

// Get all local IP addresses for this computer
function getLocalIPAddresses() {
  const ips = ['127.0.0.1']
  const nets = os.networkInterfaces()
  
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address)
      }
    }
  }
  
  return ips.sort()
}

// Read IP addresses from existing certificate
function getCertificateIPs(certPath) {
  if (!fs.existsSync(certPath)) {
    return []
  }
  
  try {
    const certPem = fs.readFileSync(certPath, 'utf8')
    const cert = forge.pki.certificateFromPem(certPem)
    const ips = []
    
    const altNames = cert.getExtension('subjectAltName')
    if (altNames && altNames.altNames) {
      for (const altName of altNames.altNames) {
        if (altName.type === 7) { // IP address type
          ips.push(altName.ip)
        }
      }
    }
    
    return ips.sort()
  } catch (error) {
    console.log('Could not read certificate IPs:', error.message)
    return []
  }
}

// Check if two IP arrays match
function arraysMatch(arr1, arr2) {
  if (arr1.length !== arr2.length) return false
  for (let i = 0; i < arr1.length; i++) {
    if (arr1[i] !== arr2[i]) return false
  }
  return true
}

// Generate SSL certificates using node-forge
function generateCertificates(certsDir, certPath, keyPath) {
  console.log('Generating SSL certificates for this computer...')
  
  if (!fs.existsSync(certsDir)) {
    fs.mkdirSync(certsDir, { recursive: true })
  }

  try {
    // Get current computer's IPs
    const ips = getLocalIPAddresses()
    
    // Generate key pair
    console.log('Generating RSA key pair...')
    const keys = forge.pki.rsa.generateKeyPair(2048)
    
    // Create certificate
    const cert = forge.pki.createCertificate()
    cert.publicKey = keys.publicKey
    cert.serialNumber = '01'
    cert.validity.notBefore = new Date()
    cert.validity.notAfter = new Date()
    cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 1)
    
    const attrs = [{
      name: 'commonName',
      value: 'localhost'
    }, {
      name: 'countryName',
      value: 'AU'
    }, {
      shortName: 'ST',
      value: 'Victoria'
    }, {
      name: 'localityName',
      value: 'Melbourne'
    }, {
      name: 'organizationName',
      value: 'Integra Systems'
    }, {
      shortName: 'OU',
      value: 'IntegraOS'
    }]
    
    cert.setSubject(attrs)
    cert.setIssuer(attrs)
    
    // Add extensions
    const altNames = [
      { type: 2, value: 'localhost' } // DNS
    ]
    
    // Add all IPs
    for (const ip of ips) {
      altNames.push({ type: 7, ip: ip }) // IP address
    }
    
    cert.setExtensions([{
      name: 'basicConstraints',
      cA: true
    }, {
      name: 'keyUsage',
      keyCertSign: true,
      digitalSignature: true,
      nonRepudiation: true,
      keyEncipherment: true,
      dataEncipherment: true
    }, {
      name: 'extKeyUsage',
      serverAuth: true,
      clientAuth: true,
      codeSigning: true,
      emailProtection: true,
      timeStamping: true
    }, {
      name: 'nsCertType',
      server: true,
      client: true,
      email: true,
      objsign: true,
      sslCA: true,
      emailCA: true,
      objCA: true
    }, {
      name: 'subjectAltName',
      altNames: altNames
    }, {
      name: 'subjectKeyIdentifier'
    }])
    
    // Self-sign certificate
    cert.sign(keys.privateKey, forge.md.sha256.create())
    
    // Convert to PEM format
    const certPem = forge.pki.certificateToPem(cert)
    const keyPem = forge.pki.privateKeyToPem(keys.privateKey)
    
    // Delete old certificates
    if (fs.existsSync(certPath)) fs.unlinkSync(certPath)
    if (fs.existsSync(keyPath)) fs.unlinkSync(keyPath)
    
    // Save to files
    fs.writeFileSync(certPath, certPem)
    fs.writeFileSync(keyPath, keyPem)
    
    console.log('✓ SSL certificates generated successfully!')
    console.log('✓ Certificate valid for IPs:', ips.join(', '))
    return true
  } catch (error) {
    console.error('✗ Failed to generate SSL certificates:', error.message)
    return false
  }
}

// Ensure certificates exist and match current IPs
function ensureCertificates() {
  const userDataPath = process.env.USER_DATA_PATH || path.join(os.homedir(), '.integraos')
  const certsDir = path.join(userDataPath, 'certs')
  const certPath = path.join(certsDir, 'cert.pem')
  const keyPath = path.join(certsDir, 'key.pem')

  // Get current IPs
  const currentIPs = getLocalIPAddresses()
  
  // Check if certificates exist
  const certsExist = fs.existsSync(certPath) && fs.existsSync(keyPath)
  
  if (!certsExist) {
    console.log('No SSL certificates found - generating new ones...')
    generateCertificates(certsDir, certPath, keyPath)
    return { cert: certPath, key: keyPath }
  }
  
  // Check if IPs match
  const certIPs = getCertificateIPs(certPath)
  const ipsMatch = arraysMatch(currentIPs, certIPs)
  
  if (!ipsMatch) {
    console.log('Computer IP address changed - regenerating certificates...')
    console.log('Old IPs:', certIPs.join(', '))
    console.log('New IPs:', currentIPs.join(', '))
    generateCertificates(certsDir, certPath, keyPath)
  } else {
    console.log('✓ Using existing SSL certificates')
    console.log('✓ Certificate valid for:', currentIPs.join(', '))
  }

  return { cert: certPath, key: keyPath }
}

console.log('═══════════════════════════════════════════════')
console.log('   IntegraOS Server - Commercial Version')
console.log('═══════════════════════════════════════════════')
console.log('Initializing...')
console.log('Port:', port)
console.log('Mode:', dev ? 'development' : 'production')
console.log('')

// Generate or load certificates
let httpsOptions = {}
try {
  const { cert, key } = ensureCertificates()
  httpsOptions = {
    key: fs.readFileSync(key),
    cert: fs.readFileSync(cert)
  }
  console.log('✓ SSL certificates loaded successfully')
} catch (error) {
  console.error('✗ SSL certificate error:', error.message)
  console.error('✗ WebRTC and HTTPS features will not work!')
  process.exit(1)
}

const app = next({ dev, hostname, port, dir: __dirname })
const handle = app.getRequestHandler()

console.log('')
console.log('Starting Next.js server...')

app.prepare()
  .then(() => {
    createServer(httpsOptions, async (req, res) => {
      try {
        const parsedUrl = parse(req.url, true)
        await handle(req, res, parsedUrl)
      } catch (err) {
        console.error('Request error:', req.url, err)
        res.statusCode = 500
        res.end('Internal server error')
      }
    }).listen(port, hostname, (err) => {
      if (err) throw err
      
      const ips = getLocalIPAddresses()
      
      console.log('')
      console.log('═══════════════════════════════════════════════')
      console.log('   ✓ IntegraOS Server is RUNNING!')
      console.log('═══════════════════════════════════════════════')
      console.log('')
      console.log('Access server from any computer at:')
      console.log('')
      ips.forEach(ip => {
        console.log(`   🌐  https://${ip}:${port}`)
      })
      console.log('')
      console.log('Keep this window open while using IntegraOS')
      console.log('═══════════════════════════════════════════════')
    })
  })
  .catch((err) => {
    console.error('Failed to start server:', err)
    process.exit(1)
  })