// components/CourseInfoCard.js
const DocInfoCard = ({ icon, label, value }) => {
    return (
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl py-5 px-5">
            <span>{icon}</span>
            <p className="text-slate-500 text-[14px] font-normal mt-4">{label}</p>
            <h4 className="text-slate-900 font-bold text-xl">{value}</h4>
        </div>
    );
};

export default DocInfoCard;
