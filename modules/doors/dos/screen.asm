; SCREEN.COM: writes the text on the DOS screen to D:\SCREEN.TXT, one line a row, spaces at the ends left off.
; The board runs it after a DOS door, so that what the door said on its own screen, such as an error, can be shown.
; Build: nasm -f bin -o SCREEN.COM screen.asm
org 100h
    mov ah, 3Ch             ; create the file
    xor cx, cx
    mov dx, fname
    int 21h
    jc done
    mov bx, ax              ; file handle
    push es
    mov ax, 40h             ; BIOS data: columns at 4Ah, last row at 84h
    mov es, ax
    mov ax, [es:4Ah]
    or ax, ax
    jnz .c
    mov ax, 80
.c: cmp ax, 132
    jbe .c2
    mov ax, 132
.c2: mov [cols], ax
    xor ax, ax
    mov al, [es:84h]
    inc ax
    cmp ax, 2
    jae .r
    mov ax, 25
.r: cmp ax, 60
    jbe .r2
    mov ax, 60
.r2: mov [rows], ax
    mov ax, 0B800h
    mov es, ax
    xor si, si              ; offset into video memory
.row:
    mov cx, [cols]
    mov di, line
    xor dx, dx              ; length up to the last character that is not a space
.col:
    mov al, [es:si]
    add si, 2
    cmp al, 0
    jne .nz
    mov al, ' '
.nz: mov [di], al
    inc di
    cmp al, ' '
    je .sp
    mov dx, di
    sub dx, line
.sp: loop .col
    mov di, line
    add di, dx
    mov word [di], 0A0Dh
    add dx, 2
    mov cx, dx
    push dx
    mov dx, line
    mov ah, 40h             ; write the row
    int 21h
    pop dx
    dec word [rows]
    jnz .row
    pop es
    mov ah, 3Eh
    int 21h
done:
    mov ax, 4C00h
    int 21h
fname db 'D:\SCREEN.TXT', 0
cols dw 80
rows dw 25
line times 136 db 0
