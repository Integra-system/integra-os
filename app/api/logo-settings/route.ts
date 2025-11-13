import { NextRequest, NextResponse } from 'next/server'
import { writeFile, readFile } from 'fs/promises'
import path from 'path'

export async function GET() {
  try {
    const configPath = path.join(process.cwd(), 'public', 'logo-config.json')
    const data = await readFile(configPath, 'utf-8')
    return NextResponse.json(JSON.parse(data))
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to read config' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const file = formData.get('logo') as File | null
    const width = formData.get('width') as string
    const height = formData.get('height') as string
    const alt = formData.get('alt') as string

    const configPath = path.join(process.cwd(), 'public', 'logo-config.json')
    
    let logoPath = '/integra-logo.png'

    // If a new file was uploaded, save it
    if (file) {
      const bytes = await file.arrayBuffer()
      const buffer = Buffer.from(bytes)
      
      const fileName = `logo-${Date.now()}.png`
      const filePath = path.join(process.cwd(), 'public', fileName)
      
      await writeFile(filePath, buffer)
      logoPath = `/${fileName}`
    }

    // Update config
    const config = {
      logoPath,
      width: parseInt(width) || 240,
      height: parseInt(height) || 240,
      alt: alt || 'Company Logo'
    }

    await writeFile(configPath, JSON.stringify(config, null, 2))

    return NextResponse.json({ success: true, config })
  } catch (error) {
    console.error('Logo upload error:', error)
    return NextResponse.json(
      { error: 'Failed to upload logo' },
      { status: 500 }
    )
  }
}
