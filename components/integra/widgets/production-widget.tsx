"use client"

interface ProductionWidgetProps {
  iconColor: string
}

export function ProductionWidget({ iconColor }: ProductionWidgetProps) {
  return (
    <div className="widget-container">
      <div className="flex items-center gap-2 mb-4">
        <i className={`fas fa-chart-simple ${iconColor}`}></i>
        <span className="font-semibold">Production Today</span>
      </div>
      <div className="flex items-end h-32 gap-3 text-center flex-grow">
        <div className="flex-1 flex flex-col justify-end items-center">
          <div className="w-full bg-accent rounded-t-sm" style={{ height: "85%" }}></div>
          <span className="text-xs mt-1">Line 1</span>
        </div>
        <div className="flex-1 flex flex-col justify-end items-center">
          <div className="w-full bg-accent rounded-t-sm" style={{ height: "95%" }}></div>
          <span className="text-xs mt-1">Line 2</span>
        </div>
        <div className="flex-1 flex flex-col justify-end items-center">
          <div className="w-full bg-accent rounded-t-sm" style={{ height: "60%" }}></div>
          <span className="text-xs mt-1">Line 3</span>
        </div>
        <div className="flex-1 flex flex-col justify-end items-center">
          <div className="w-full bg-accent rounded-t-sm" style={{ height: "75%" }}></div>
          <span className="text-xs mt-1">Line 4</span>
        </div>
      </div>
    </div>
  )
}
