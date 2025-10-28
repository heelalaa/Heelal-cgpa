
export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
}

export interface Subject {
  id: string;
  name: string;
  score: number;
  credits: number;
}
