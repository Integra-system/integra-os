import { NextResponse } from "next/server"
import { promises as fs } from "fs"
import path from "path"

const DATA_DIR = path.join(process.cwd(), "data")
const NOTIFICATIONS_FILE = path.join(DATA_DIR, "notifications.json")

interface Notification {
  id: string
  deviceId: string
  from_device: string
  type: string
  title: string
  message?: string
  data?: any
  read: boolean
  timestamp: number
}

async function ensureDataDir() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true })
  } catch (error) {}
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { toDevice, fromDevice, type, title, message, data } = body

    console.log("[v0] [API] POST /api/notifications - Creating notification")

    await ensureDataDir()

    let notifications: Notification[] = []
    try {
      const fileData = await fs.readFile(NOTIFICATIONS_FILE, "utf-8")
      notifications = JSON.parse(fileData)
    } catch (error) {
      console.log("[v0] [API] Creating new notifications file")
    }

    const newNotification: Notification = {
      id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      deviceId: toDevice,
      from_device: fromDevice,
      type,
      title,
      message,
      data,
      read: false,
      timestamp: Date.now(),
    }

    notifications.push(newNotification)

    await fs.writeFile(NOTIFICATIONS_FILE, JSON.stringify(notifications, null, 2))

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] [API] Error creating notification:", error)
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
