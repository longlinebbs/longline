; A tiny DOS door for testing: talks on COM1 through the UART, says hello, echoes keys upper-cased, Q quits.
org 100h
COM equ 3F8h
start:
    ; read the first line of D:\DOOR.SYS and send it back, to prove the drop file is there
    mov dx, msg1
    call sends
    mov ax, 3D00h          ; open D:\DOOR.SYS
    mov dx, fname
    int 21h
    jc .nofile
    mov bx, ax
    mov ah, 3Fh
    mov cx, 8
    mov dx, buf
    int 21h
    mov cx, ax
    mov si, buf
.l1: jcxz .done1
    lodsb
    cmp al, 13
    je .done1
    call sendc
    dec cx
    jmp .l1
.done1:
    mov ah, 3Eh
    int 21h
    jmp .go
.nofile:
    mov dx, msg3
    call sends
.go:
    mov dx, msg2
    call sends
.loop:
    mov dx, COM+5
    in al, dx
    test al, 1
    jz .loop
    mov dx, COM
    in al, dx
    cmp al, 'q'
    je .quit
    cmp al, 'Q'
    je .quit
    cmp al, 'a'
    jb .s
    cmp al, 'z'
    ja .s
    sub al, 32
.s: call sendc
    jmp .loop
.quit:
    mov dx, bye
    call sends
    ; let the last bytes leave
    mov cx, 0FFFFh
.w: loop .w
    mov ax, 4C00h
    int 21h
sendc:  ; AL -> COM1
    push dx
    push ax
    mov dx, COM+5
.t: in al, dx
    test al, 20h
    jz .t
    pop ax
    mov dx, COM
    out dx, al
    pop dx
    ret
sends:  ; DX -> '$'-terminated string
    push si
    mov si, dx
.n: lodsb
    cmp al, '$'
    je .e
    call sendc
    jmp .n
.e: pop si
    ret
fname db 'D:\DOOR.SYS',0
msg1 db 27,'[1;33mHello from DOS. Drop file says: $'
msg2 db 13,10,'Type, and Q to leave.',27,'[0m',13,10,'$'
msg3 db '(no drop file)$'
bye db 13,10,'Goodbye from DOS.',13,10,'$'
buf times 16 db 0
