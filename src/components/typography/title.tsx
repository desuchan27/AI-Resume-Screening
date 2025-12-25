type TitleProps = {
  title: string;
  subtitle?: string;
  textAlign?: "left" | "center" | "right"
};

export function Title({title, subtitle, textAlign = "center"}: TitleProps) {
  return (
    <div className={`flex flex-col gap-[0.5rem] py-[1rem] text-${textAlign}`}>
      <h1 className="text-[1.185rem] md:text-[1.5rem] font-semibold text-center pb-[0.5rem]">{title}</h1>
      <p className="text-[0.875rem] md:text-[1rem]">{subtitle}</p>
    </div>
  )
}
