// Feriados que não contam como dia útil nos prazos do Gantt (aba Gantt do CRM novo).
// Para acrescentar um feriado, coloque a data no formato "AAAA-MM-DD" nesta lista. Nada mais precisa mudar.
// Dia útil = segunda a sexta, menos estes dias.
export const FERIADOS: string[] = [
  "2026-12-25", // Natal
  "2027-01-01", // Confraternização Universal
];
