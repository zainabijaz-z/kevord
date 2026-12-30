/// <reference types="vite/client" />

declare module 'virtual:project-files' {
  export interface ProjectSourceFile {
    path: string;
    content: string;
    size: number;
  }

  export const projectFiles: ProjectSourceFile[];
}
